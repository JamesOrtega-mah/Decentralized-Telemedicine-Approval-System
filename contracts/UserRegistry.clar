(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-INVALID-ROLE u101)
(define-constant ERR-INVALID-PROOF-HASH u102)
(define-constant ERR-ALREADY-REGISTERED u103)
(define-constant ERR-INVALID-UPDATE u104)
(define-constant ERR-USER-NOT-FOUND u105)
(define-constant ERR-ROLE-ASSIGNMENT-LOCKED u106)
(define-constant ERR-INVALID-NAME u107)
(define-constant ERR-INVALID-LOCATION u108)
(define-constant ERR-INVALID-SPECIALTY u109)
(define-constant ERR-INVALID-EMAIL u110)
(define-constant ERR-INVALID-PHONE u111)
(define-constant ERR-INVALID-VERIFICATION-STATUS u112)
(define-constant ERR-INVALID-TIMESTAMP u113)
(define-constant ERR-AUTHORITY-NOT-SET u114)
(define-constant ERR-INVALID-AUTHORITY u115)
(define-constant ERR-MAX-PROOF-LENGTH u116)
(define-constant ERR-INVALID-STATUS u117)
(define-constant ERR-UPDATE-NOT-ALLOWED u118)
(define-constant ERR-INVALID-PARAM u119)
(define-constant ERR-VERIFICATION-FAILED u120)

(define-data-var next-user-id uint u0)
(define-data-var admin-principal principal tx-sender)
(define-data-var verification-authority (optional principal) none)
(define-data-var registration-fee uint u500)

(define-map users
  uint
  {
    principal: principal,
    role: (string-ascii 10),
    proof-hash: (buff 32),
    name: (string-utf8 50),
    location: (string-utf8 100),
    specialty: (optional (string-utf8 50)),
    email: (optional (string-utf8 100)),
    phone: (optional (string-utf8 20)),
    verified: bool,
    registration-timestamp: uint,
    last-update-timestamp: uint
  }
)

(define-map users-by-principal
  principal
  uint
)

(define-map user-updates
  uint
  {
    updated-name: (string-utf8 50),
    updated-location: (string-utf8 100),
    updated-specialty: (optional (string-utf8 50)),
    updated-email: (optional (string-utf8 100)),
    updated-phone: (optional (string-utf8 20)),
    update-timestamp: uint,
    updater: principal
  }
)

(define-read-only (get-user (id uint))
  (map-get? users id)
)

(define-read-only (get-user-by-principal (user-principal principal))
  (let ((id (map-get? users-by-principal user-principal)))
    (match id user-id (get-user user-id) none)
  )
)

(define-read-only (get-user-updates (id uint))
  (map-get? user-updates id)
)

(define-read-only (is-registered (user-principal principal))
  (is-some (map-get? users-by-principal user-principal))
)

(define-read-only (is-doctor (user-principal principal))
  (let ((user (get-user-by-principal user-principal)))
    (match user
      u (and (is-eq (get role u) "doctor") (get verified u))
      false
    )
  )
)

(define-private (validate-role (role (string-ascii 10)))
  (if (or (is-eq role "patient") (is-eq role "doctor"))
    (ok true)
    (err ERR-INVALID-ROLE)
  )
)

(define-private (validate-proof-hash (hash (buff 32)))
  (if (is-eq (len hash) u32)
    (ok true)
    (err ERR-INVALID-PROOF-HASH)
  )
)

(define-private (validate-name (name (string-utf8 50)))
  (if (and (> (len name) u0) (<= (len name) u50))
    (ok true)
    (err ERR-INVALID-NAME)
  )
)

(define-private (validate-location (loc (string-utf8 100)))
  (if (<= (len loc) u100)
    (ok true)
    (err ERR-INVALID-LOCATION)
  )
)

(define-private (validate-specialty (spec (optional (string-utf8 50))))
  (match spec s
    (if (<= (len s) u50) (ok true) (err ERR-INVALID-SPECIALTY))
    (ok true)
  )
)

(define-private (validate-email (email (optional (string-utf8 100))))
  (match email e
    (if (<= (len e) u100) (ok true) (err ERR-INVALID-EMAIL))
    (ok true)
  )
)

(define-private (validate-phone (phone (optional (string-utf8 20))))
  (match phone p
    (if (<= (len p) u20) (ok true) (err ERR-INVALID-PHONE))
    (ok true)
  )
)

(define-private (validate-timestamp (ts uint))
  (if (>= ts block-height)
    (ok true)
    (err ERR-INVALID-TIMESTAMP)
  )
)

(define-public (set-verification-authority (authority principal))
  (begin
    (asserts! (is-eq tx-sender (var-get admin-principal)) (err ERR-NOT-AUTHORIZED))
    (var-set verification-authority (some authority))
    (ok true)
  )
)

(define-public (set-registration-fee (new-fee uint))
  (begin
    (asserts! (is-eq tx-sender (var-get admin-principal)) (err ERR-NOT-AUTHORIZED))
    (var-set registration-fee new-fee)
    (ok true)
  )
)

(define-public (register-user
  (role (string-ascii 10))
  (proof-hash (buff 32))
  (name (string-utf8 50))
  (location (string-utf8 100))
  (specialty (optional (string-utf8 50)))
  (email (optional (string-utf8 100)))
  (phone (optional (string-utf8 20)))
  )
  (let (
    (next-id (var-get next-user-id))
    (authority (var-get verification-authority))
    (verified (if (is-eq role "patient") true false))
  )
    (try! (validate-role role))
    (try! (validate-proof-hash proof-hash))
    (try! (validate-name name))
    (try! (validate-location location))
    (try! (validate-specialty specialty))
    (try! (validate-email email))
    (try! (validate-phone phone))
    (asserts! (not (is-registered tx-sender)) (err ERR-ALREADY-REGISTERED))
    (match authority auth
      (try! (stx-transfer? (var-get registration-fee) tx-sender auth))
      (err ERR-AUTHORITY-NOT-SET)
    )
    (map-set users next-id
      {
        principal: tx-sender,
        role: role,
        proof-hash: proof-hash,
        name: name,
        location: location,
        specialty: specialty,
        email: email,
        phone: phone,
        verified: verified,
        registration-timestamp: block-height,
        last-update-timestamp: block-height
      }
    )
    (map-set users-by-principal tx-sender next-id)
    (var-set next-user-id (+ next-id u1))
    (print { event: "user-registered", id: next-id, role: role })
    (ok next-id)
  )
)

(define-public (verify-user (user-id uint))
  (let ((user (map-get? users user-id)))
    (match user u
      (begin
        (asserts! (is-some (var-get verification-authority)) (err ERR-AUTHORITY-NOT-SET))
        (asserts! (is-eq tx-sender (unwrap! (var-get verification-authority) (err ERR-AUTHORITY-NOT-SET))) (err ERR-NOT-AUTHORIZED))
        (asserts! (not (get verified u)) (err ERR-INVALID-VERIFICATION-STATUS))
        (map-set users user-id
          (merge u { verified: true })
        )
        (print { event: "user-verified", id: user-id })
        (ok true)
      )
      (err ERR-USER-NOT-FOUND)
    )
  )
)

(define-public (update-profile
  (name (string-utf8 50))
  (location (string-utf8 100))
  (specialty (optional (string-utf8 50)))
  (email (optional (string-utf8 100)))
  (phone (optional (string-utf8 20)))
  )
  (let (
    (user-id (map-get? users-by-principal tx-sender))
    (current-block block-height)
  )
    (match user-id id
      (let ((user (unwrap! (map-get? users id) (err ERR-USER-NOT-FOUND))))
        (try! (validate-name name))
        (try! (validate-location location))
        (try! (validate-specialty specialty))
        (try! (validate-email email))
        (try! (validate-phone phone))
        (asserts! (is-eq (get principal user) tx-sender) (err ERR-NOT-AUTHORIZED))
        (map-set users id
          (merge user
            {
              name: name,
              location: location,
              specialty: specialty,
              email: email,
              phone: phone,
              last-update-timestamp: current-block
            }
          )
        )
        (map-set user-updates id
          {
            updated-name: name,
            updated-location: location,
            updated-specialty: specialty,
            updated-email: email,
            updated-phone: phone,
            update-timestamp: current-block,
            updater: tx-sender
          }
        )
        (print { event: "profile-updated", id: id })
        (ok true)
      )
      (err ERR-USER-NOT-FOUND)
    )
  )
)

(define-public (get-user-count)
  (ok (var-get next-user-id))
)