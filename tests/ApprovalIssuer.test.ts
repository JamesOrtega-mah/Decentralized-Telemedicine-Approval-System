// tests/approval-issuer.test.ts
import { describe, it, expect, beforeEach } from "vitest";

type Approval = {
  patient: string;
  doctor: string;
  visitType: string;
  specialty: string | null;
  issuedAt: number;
  expiresAt: number;
  isRevoked: boolean;
  emergencyLock: boolean;
  signatureHash: string;
  metadataUri: string | null;
};

type Result<T> = { ok: true; value: T } | { ok: false; value: number };

const ERR_NOT_AUTHORIZED = 100;
const ERR_DOCTOR_NOT_VERIFIED = 101;
const ERR_PATIENT_NOT_REGISTERED = 102;
const ERR_ALREADY_REVOKED = 105;
const ERR_INVALID_EXPIRATION = 106;
const ERR_INVALID_VISIT_TYPE = 107;
const ERR_EMERGENCY_LOCKED = 110;

class ApprovalIssuerMock {
  blockHeight = 1000;
  nextApprovalId = 1;
  userRegistry: string | null = null;
  approvals = new Map<number, Approval>();
  patientApprovals = new Map<string, number[]>();
  doctorIssued = new Map<string, number[]>();
  caller = "STDOCTOR123";
  owner = "STOWNER123";

  constructor() {
    this.reset();
  }

  reset() {
    this.blockHeight = 1000;
    this.nextApprovalId = 1;
    this.userRegistry = null;
    this.approvals.clear();
    this.patientApprovals.clear();
    this.doctorIssued.clear();
    this.caller = "STDOCTOR123";
  }

  setUserRegistry(registry: string): Result<boolean> {
    if (this.caller !== this.owner) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (this.userRegistry !== null) return { ok: false, value: ERR_NOT_AUTHORIZED };
    this.userRegistry = registry;
    return { ok: true, value: true };
  }

  mockVerifyDoctor(doctor: string): Result<boolean> {
    if (!this.userRegistry) return { ok: false, value: ERR_DOCTOR_NOT_VERIFIED };
    return { ok: true, value: doctor === "STDOCTOR123" || doctor === "STDOCTOR456" };
  }

  mockVerifyPatient(patient: string): Result<boolean> {
    if (!this.userRegistry) return { ok: false, value: ERR_PATIENT_NOT_REGISTERED };
    return { ok: true, value: patient.startsWith("STPATIENT") };
  }

  issueApproval(
    patient: string,
    visitType: string,
    specialty: string | null,
    validForBlocks: number,
    emergencyLock: boolean,
    signatureHash: string,
    metadataUri: string | null
  ): Result<number> {
    const doctorCheck = this.mockVerifyDoctor(this.caller);
    if (!doctorCheck.ok) return { ok: false, value: doctorCheck.value as number };

    const patientCheck = this.mockVerifyPatient(patient);
    if (!patientCheck.ok) return { ok: false, value: patientCheck.value as number };

    if (!["general", "specialist", "emergency", "follow-up"].includes(visitType))
      return { ok: false, value: ERR_INVALID_VISIT_TYPE };

    if (validForBlocks === 0) return { ok: false, value: ERR_INVALID_EXPIRATION };
    if (emergencyLock && visitType !== "emergency") return { ok: false, value: ERR_EMERGENCY_LOCKED };

    const id = this.nextApprovalId++;
    const expiresAt = this.blockHeight + validForBlocks;

    const approval: Approval = {
      patient,
      doctor: this.caller,
      visitType,
      specialty,
      issuedAt: this.blockHeight,
      expiresAt,
      isRevoked: false,
      emergencyLock,
      signatureHash,
      metadataUri,
    };

    this.approvals.set(id, approval);
    this.patientApprovals.set(patient, [
      ...(this.patientApprovals.get(patient) || []),
      id,
    ]);
    this.doctorIssued.set(this.caller, [
      ...(this.doctorIssued.get(this.caller) || []),
      id,
    ]);

    return { ok: true, value: id };
  }

  revokeApproval(id: number): Result<boolean> {
    const approval = this.approvals.get(id);
    if (!approval) return { ok: false, value: 104 };

    if (this.caller !== approval.doctor && this.caller !== this.owner)
      return { ok: false, value: ERR_NOT_AUTHORIZED };

    if (approval.isRevoked) return { ok: false, value: ERR_ALREADY_REVOKED };
    if (approval.emergencyLock) return { ok: false, value: ERR_EMERGENCY_LOCKED };

    approval.isRevoked = true;
    this.approvals.set(id, approval);
    return { ok: true, value: true };
  }

  extendApproval(id: number, additionalBlocks: number): Result<boolean> {
    const approval = this.approvals.get(id);
    if (!approval) return { ok: false, value: 104 };
    if (this.caller !== approval.doctor) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (approval.isRevoked) return { ok: false, value: ERR_ALREADY_REVOKED };
    if (additionalBlocks === 0) return { ok: false, value: ERR_INVALID_EXPIRATION };

    approval.expiresAt += additionalBlocks;
    this.approvals.set(id, approval);
    return { ok: true, value: true };
  }

  getApproval(id: number): Approval | null {
    return this.approvals.get(id) || null;
  }
}

describe("ApprovalIssuer Contract", () => {
  let contract: ApprovalIssuerMock;

  beforeEach(() => {
    contract = new ApprovalIssuerMock();
    contract.reset();
    contract.caller = contract.owner;
    contract.setUserRegistry("STREGISTRY");
  });

  it("sets user registry only once by owner", () => {
    contract.caller = "STHACKER";
    const result = contract.setUserRegistry("STREGISTRY2");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("issues general approval successfully", () => {
    contract.caller = "STDOCTOR123";
    const result = contract.issueApproval(
      "STPATIENT999",
      "general",
      null,
      720,
      false,
      "0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef",
      null
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(1);

    const approval = contract.getApproval(1);
    expect(approval?.visitType).toBe("general");
    expect(approval?.patient).toBe("STPATIENT999");
    expect(approval?.doctor).toBe("STDOCTOR123");
    expect(approval?.expiresAt).toBe(1000 + 720);
    expect(approval?.isRevoked).toBe(false);
  });

  it("issues emergency approval with lock", () => {
    contract.caller = "STDOCTOR456";
    const result = contract.issueApproval(
      "STPATIENT111",
      "emergency",
      "cardiology",
      1440,
      true,
      "0xdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef",
      "ipfs://emergency-record"
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(1);

    const approval = contract.getApproval(1);
    expect(approval?.emergencyLock).toBe(true);
    expect(approval?.metadataUri).toBe("ipfs://emergency-record");
  });

  it("prevents revoking emergency-locked approval", () => {
    contract.caller = "STDOCTOR123";
    contract.issueApproval(
      "STPATIENT999",
      "emergency",
      null,
      100,
      true,
      "0xabcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890",
      null
    );
    const revoke = contract.revokeApproval(1);
    expect(revoke.ok).toBe(false);
    expect(revoke.value).toBe(ERR_EMERGENCY_LOCKED);
  });

  it("allows doctor to revoke own non-emergency approval", () => {
    contract.caller = "STDOCTOR123";
    contract.issueApproval(
      "STPATIENT999",
      "follow-up",
      "dermatology",
      500,
      false,
      "0x9876543210fedcba9876543210fedcba9876543210fedcba9876543210fedcba",
      null
    );
    const result = contract.revokeApproval(1);
    expect(result.ok).toBe(true);
    const approval = contract.getApproval(1);
    expect(approval?.isRevoked).toBe(true);
  });

  it("allows owner to revoke any approval", () => {
    contract.caller = "STDOCTOR123";
    contract.issueApproval("STPATIENT999", "general", null, 300, false, "0xabc", null);
    contract.caller = contract.owner;
    const result = contract.revokeApproval(1);
    expect(result.ok).toBe(true);
  });

  it("extends approval expiration successfully", () => {
    contract.caller = "STDOCTOR123";
    contract.issueApproval("STPATIENT999", "specialist", "neurology", 200, false, "0x123", null);
    const extend = contract.extendApproval(1, 500);
    expect(extend.ok).toBe(true);
    const approval = contract.getApproval(1);
    expect(approval?.expiresAt).toBe(1000 + 200 + 500);
  });

  it("tracks patient and doctor approval lists", () => {
    contract.caller = "STDOCTOR123";
    contract.issueApproval("STPATIENT111", "general", null, 100, false, "0x1", null);
    contract.issueApproval("STPATIENT222", "specialist", "cardiology", 200, false, "0x2", null);
    contract.issueApproval("STPATIENT111", "follow-up", null, 300, false, "0x3", null);

    expect(contract.patientApprovals.get("STPATIENT111")).toEqual([1, 3]);
    expect(contract.patientApprovals.get("STPATIENT222")).toEqual([2]);
    expect(contract.doctorIssued.get("STDOCTOR123")).toEqual([1, 2, 3]);
  });

  it("rejects invalid visit type", () => {
    contract.caller = "STDOCTOR123";
    const result = contract.issueApproval(
      "STPATIENT999",
      "invalid-type" as any,
      null,
      100,
      false,
      "0x000",
      null
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_VISIT_TYPE);
  });
});