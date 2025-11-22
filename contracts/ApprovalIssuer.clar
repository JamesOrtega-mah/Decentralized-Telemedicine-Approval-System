;; contracts/ApprovalIssuer.clar

(define-constant CONTRACT-OWNER tx-sender)

(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-DOCTOR-NOT-VERIFIED u101)
(define-constant ERR-PATIENT-NOT-REGISTERED u102)
(define-constant ERR-APPROVAL-NOT-FOUND u104)
(define-constant ERR-ALREADY-REVOKED u105)
(define-constant ERR-INVALID-EXPIRATION u106)
(define-constant ERR-INVALID-VISIT-TYPE u107)
(define-constant ERR-EMERGENCY-LOCKED u110)

(define-constant VISIT-GENERAL "general")
(define-constant VISIT-SPECIALIST "specialist")
(define-constant VISIT-EMERGENCY "emergency")
(define-constant VISIT-FOLLOWUP "follow-up")

(define-data-var next-approval-id uint u1)
(define-data-var user-registry-principal (optional principal) none)

(define-map approvals uint
  {
    patient: principal,
    doctor: principal,
    visit-type: (string-ascii 20),
    specialty: (optional (string-ascii 50)),
    issued-at: uint,
    expires-at: uint,
    is-revoked: bool,
    emergency-lock: bool,
    signature-hash: (buff 32),
    metadata-uri: (optional (string-utf8 256))
  }
)

(define-map patient-approvals principal (list 200 uint))
(define-map doctor-issued principal (list 1000 uint))

(define-read-only (get-approval (id uint))
  (map-get? approvals id)
)

(define-read-only (get-patient-approvals (patient principal))
  (map-get? patient-approvals patient)
)

(define-read-only (get-doctor-issued (doctor principal))
  (map-get? doctor-issued doctor)
)

(define-read-only (is-valid-approval (id uint))
  (match (map-get? approvals id)
    approval
      (and
        (not (get is-revoked approval))
        (<= block-height (get expires-at approval))
      )
    false)
)

(define-public (set-user-registry (registry principal))
  (begin
    (asserts! (is-eq tx-sender CONTRACT-OWNER) (err ERR-NOT-AUTHORIZED))
    (asserts! (is-none (var-get user-registry-principal)) (err ERR-NOT-AUTHORIZED))
    (ok (var-set user-registry-principal (some registry)))
  )
)

(define-private (is-doctor-verified (doctor principal))
  (match (var-get user-registry-principal)
    registry (contract-call? registry is-verified-doctor doctor)
    (err ERR-DOCTOR-NOT-VERIFIED))
)

(define-private (is-patient-registered (patient principal))
  (match (var-get user-registry-principal)
    registry (contract-call? registry is-patient patient)
    (err ERR-PATIENT-NOT-REGISTERED))
)

(define-private (valid-visit-type (vtype (string-ascii 20)))
  (or
    (is-eq vtype VISIT-GENERAL)
    (is-eq vtype VISIT-SPECIALIST)
    (is-eq vtype VISIT-EMERGENCY)
    (is-eq vtype VISIT-FOLLOWUP))
)

(define-public (issue-approval
    (patient principal)
    (visit-type (string-ascii 20))
    (specialty (optional (string-ascii 50)))
    (valid-for-blocks uint)
    (emergency-lock bool)
    (signature-hash (buff 32))
    (metadata-uri (optional (string-utf8 256))))
  (let (
    (approval-id (var-get next-approval-id))
    (expires-at (+ block-height valid-for-blocks))
  )
    (try! (is-doctor-verified tx-sender))
    (try! (is-patient-registered patient))
    (asserts! (valid-visit-type visit-type) (err ERR-INVALID-VISIT-TYPE))
    (asserts! (> valid-for-blocks u0) (err ERR-INVALID-EXPIRATION))
    (asserts! (or (not emergency-lock) (is-eq visit-type VISIT-EMERGENCY)) (err ERR-EMERGENCY-LOCKED))

    (map-set approvals approval-id
      {
        patient: patient,
        doctor: tx-sender,
        visit-type: visit-type,
        specialty: specialty,
        issued-at: block-height,
        expires-at: expires-at,
        is-revoked: false,
        emergency-lock: emergency-lock,
        signature-hash: signature-hash,
        metadata-uri: metadata-uri
      }
    )

    (map-set patient-approvals patient
      (unwrap! (as-max-len?
        (append (default-to (list) (map-get? patient-approvals patient)) approval-id)
        u200)
        (err u999))
    )

    (map-set doctor-issued tx-sender
      (unwrap! (as-max-len?
        (append (default-to (list) (map-get? doctor-issued tx-sender)) approval-id)
        u1000)
        (err u999))
    )

    (var-set next-approval-id (+ approval-id u1))
    (ok approval-id))
)

(define-public (revoke-approval (approval-id uint))
  (match (map-get? approvals approval-id)
    approval
      (begin
        (asserts!
          (or (is-eq tx-sender (get doctor approval)) (is-eq tx-sender CONTRACT-OWNER))
          (err ERR-NOT-AUTHORIZED))
        (asserts! (not (get is-revoked approval)) (err ERR-ALREADY-REVOKED))
        (asserts! (not (get emergency-lock approval)) (err ERR-EMERGENCY-LOCKED))
        (ok (map-set approvals approval-id (merge approval { is-revoked: true }))))
    (err ERR-APPROVAL-NOT-FOUND))
)

(define-public (extend-approval (approval-id uint) (additional-blocks uint))
  (match (map-get? approvals approval-id)
    approval
      (begin
        (asserts! (is-eq tx-sender (get doctor approval)) (err ERR-NOT-AUTHORIZED))
        (asserts! (not (get is-revoked approval)) (err ERR-ALREADY-REVOKED))
        (asserts! (> additional-blocks u0) (err ERR-INVALID-EXPIRATION))
        (ok (map-set approvals approval-id
          (merge approval { expires-at: (+ (get expires-at approval) additional-blocks) }))))
    (err ERR-APPROVAL-NOT-FOUND))
)