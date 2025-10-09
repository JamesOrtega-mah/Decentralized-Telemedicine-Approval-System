import { describe, it, expect, beforeEach } from "vitest";
import { stringAsciiCV, stringUtf8CV, bufferCV, someCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 100;
const ERR_INVALID_ROLE = 101;
const ERR_INVALID_PROOF_HASH = 102;
const ERR_ALREADY_REGISTERED = 103;
const ERR_USER_NOT_FOUND = 105;
const ERR_INVALID_NAME = 107;
const ERR_INVALID_LOCATION = 108;
const ERR_INVALID_SPECIALTY = 109;
const ERR_INVALID_EMAIL = 110;
const ERR_INVALID_PHONE = 111;
const ERR_INVALID_VERIFICATION_STATUS = 112;
const ERR_AUTHORITY_NOT_SET = 114;

interface User {
  principal: string;
  role: string;
  proofHash: Uint8Array;
  name: string;
  location: string;
  specialty: string | null;
  email: string | null;
  phone: string | null;
  verified: boolean;
  registrationTimestamp: number;
  lastUpdateTimestamp: number;
}

interface UserUpdate {
  updatedName: string;
  updatedLocation: string;
  updatedSpecialty: string | null;
  updatedEmail: string | null;
  updatedPhone: string | null;
  updateTimestamp: number;
  updater: string;
}

type Result<T> = { ok: true; value: T } | { ok: false; value: number };

class UserRegistryMock {
  state: {
    nextUserId: number;
    adminPrincipal: string;
    verificationAuthority: string | null;
    registrationFee: number;
    users: Map<number, User>;
    usersByPrincipal: Map<string, number>;
    userUpdates: Map<number, UserUpdate>;
  } = {
    nextUserId: 0,
    adminPrincipal: "ST1TEST",
    verificationAuthority: null,
    registrationFee: 500,
    users: new Map(),
    usersByPrincipal: new Map(),
    userUpdates: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1TEST";
  stxTransfers: Array<{ amount: number; from: string; to: string | null }> = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      nextUserId: 0,
      adminPrincipal: "ST1TEST",
      verificationAuthority: null,
      registrationFee: 500,
      users: new Map(),
      usersByPrincipal: new Map(),
      userUpdates: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1TEST";
    this.stxTransfers = [];
  }

  setVerificationAuthority(authority: string): Result<boolean> {
    if (this.caller !== this.state.adminPrincipal) {
      return { ok: false, value: ERR_NOT_AUTHORIZED };
    }
    this.state.verificationAuthority = authority;
    return { ok: true, value: true };
  }

  setRegistrationFee(newFee: number): Result<boolean> {
    if (this.caller !== this.state.adminPrincipal) {
      return { ok: false, value: ERR_NOT_AUTHORIZED };
    }
    this.state.registrationFee = newFee;
    return { ok: true, value: true };
  }

  registerUser(
    role: string,
    proofHash: Uint8Array,
    name: string,
    location: string,
    specialty: string | null,
    email: string | null,
    phone: string | null
  ): Result<number> {
    if (!["patient", "doctor"].includes(role)) {
      return { ok: false, value: ERR_INVALID_ROLE };
    }
    if (proofHash.length !== 32) {
      return { ok: false, value: ERR_INVALID_PROOF_HASH };
    }
    if (name.length === 0 || name.length > 50) {
      return { ok: false, value: ERR_INVALID_NAME };
    }
    if (location.length > 100) {
      return { ok: false, value: ERR_INVALID_LOCATION };
    }
    if (specialty && specialty.length > 50) {
      return { ok: false, value: ERR_INVALID_SPECIALTY };
    }
    if (email && email.length > 100) {
      return { ok: false, value: ERR_INVALID_EMAIL };
    }
    if (phone && phone.length > 20) {
      return { ok: false, value: ERR_INVALID_PHONE };
    }
    if (this.state.usersByPrincipal.has(this.caller)) {
      return { ok: false, value: ERR_ALREADY_REGISTERED };
    }
    if (!this.state.verificationAuthority) {
      return { ok: false, value: ERR_AUTHORITY_NOT_SET };
    }
    this.stxTransfers.push({ amount: this.state.registrationFee, from: this.caller, to: this.state.verificationAuthority });

    const id = this.state.nextUserId;
    const verified = role === "patient";
    const user: User = {
      principal: this.caller,
      role,
      proofHash,
      name,
      location,
      specialty,
      email,
      phone,
      verified,
      registrationTimestamp: this.blockHeight,
      lastUpdateTimestamp: this.blockHeight,
    };
    this.state.users.set(id, user);
    this.state.usersByPrincipal.set(this.caller, id);
    this.state.nextUserId++;
    return { ok: true, value: id };
  }

  verifyUser(userId: number): Result<boolean> {
    const user = this.state.users.get(userId);
    if (!user) {
      return { ok: false, value: ERR_USER_NOT_FOUND };
    }
    if (!this.state.verificationAuthority) {
      return { ok: false, value: ERR_AUTHORITY_NOT_SET };
    }
    if (this.caller !== this.state.verificationAuthority) {
      return { ok: false, value: ERR_NOT_AUTHORIZED };
    }
    if (user.verified) {
      return { ok: false, value: ERR_INVALID_VERIFICATION_STATUS };
    }
    this.state.users.set(userId, { ...user, verified: true });
    return { ok: true, value: true };
  }

  updateProfile(
    name: string,
    location: string,
    specialty: string | null,
    email: string | null,
    phone: string | null
  ): Result<boolean> {
    const id = this.state.usersByPrincipal.get(this.caller);
    if (id === undefined) {
      return { ok: false, value: ERR_USER_NOT_FOUND };
    }
    const user = this.state.users.get(id);
    if (!user) {
      return { ok: false, value: ERR_USER_NOT_FOUND };
    }
    if (user.principal !== this.caller) {
      return { ok: false, value: ERR_NOT_AUTHORIZED };
    }
    if (name.length === 0 || name.length > 50) {
      return { ok: false, value: ERR_INVALID_NAME };
    }
    if (location.length > 100) {
      return { ok: false, value: ERR_INVALID_LOCATION };
    }
    if (specialty && specialty.length > 50) {
      return { ok: false, value: ERR_INVALID_SPECIALTY };
    }
    if (email && email.length > 100) {
      return { ok: false, value: ERR_INVALID_EMAIL };
    }
    if (phone && phone.length > 20) {
      return { ok: false, value: ERR_INVALID_PHONE };
    }
    const updatedUser: User = {
      ...user,
      name,
      location,
      specialty,
      email,
      phone,
      lastUpdateTimestamp: this.blockHeight,
    };
    this.state.users.set(id, updatedUser);
    this.state.userUpdates.set(id, {
      updatedName: name,
      updatedLocation: location,
      updatedSpecialty: specialty,
      updatedEmail: email,
      updatedPhone: phone,
      updateTimestamp: this.blockHeight,
      updater: this.caller,
    });
    return { ok: true, value: true };
  }

  getUser(id: number): User | null {
    return this.state.users.get(id) || null;
  }

  getUserByPrincipal(principal: string): User | null {
    const id = this.state.usersByPrincipal.get(principal);
    if (id === undefined) return null;
    return this.getUser(id);
  }

  isRegistered(principal: string): boolean {
    return this.state.usersByPrincipal.has(principal);
  }

  isDoctor(principal: string): boolean {
    const user = this.getUserByPrincipal(principal);
    return user ? user.role === "doctor" && user.verified : false;
  }

  getUserCount(): Result<number> {
    return { ok: true, value: this.state.nextUserId };
  }
}

describe("UserRegistry", () => {
  let contract: UserRegistryMock;

  beforeEach(() => {
    contract = new UserRegistryMock();
    contract.reset();
  });

  it("registers a patient successfully", () => {
    contract.setVerificationAuthority("ST2AUTH");
    const proofHash = new Uint8Array(32).fill(0);
    const result = contract.registerUser(
      "patient",
      proofHash,
      "John Doe",
      "New York",
      null,
      "john@example.com",
      "1234567890"
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(0);
    const user = contract.getUser(0);
    expect(user?.role).toBe("patient");
    expect(user?.verified).toBe(true);
    expect(contract.stxTransfers).toEqual([{ amount: 500, from: "ST1TEST", to: "ST2AUTH" }]);
  });

  it("registers a doctor successfully", () => {
    contract.setVerificationAuthority("ST2AUTH");
    const proofHash = new Uint8Array(32).fill(0);
    const result = contract.registerUser(
      "doctor",
      proofHash,
      "Dr. Smith",
      "Los Angeles",
      "Cardiology",
      "smith@example.com",
      "0987654321"
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(0);
    const user = contract.getUser(0);
    expect(user?.role).toBe("doctor");
    expect(user?.verified).toBe(false);
  });

  it("rejects registration without authority set", () => {
    const proofHash = new Uint8Array(32).fill(0);
    const result = contract.registerUser(
      "patient",
      proofHash,
      "John Doe",
      "New York",
      null,
      "john@example.com",
      "1234567890"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_AUTHORITY_NOT_SET);
  });

  it("rejects duplicate registration", () => {
    contract.setVerificationAuthority("ST2AUTH");
    const proofHash = new Uint8Array(32).fill(0);
    contract.registerUser(
      "patient",
      proofHash,
      "John Doe",
      "New York",
      null,
      "john@example.com",
      "1234567890"
    );
    const result = contract.registerUser(
      "patient",
      proofHash,
      "John Doe",
      "New York",
      null,
      "john@example.com",
      "1234567890"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_ALREADY_REGISTERED);
  });

  it("verifies a doctor successfully", () => {
    contract.setVerificationAuthority("ST2AUTH");
    const proofHash = new Uint8Array(32).fill(0);
    contract.registerUser(
      "doctor",
      proofHash,
      "Dr. Smith",
      "Los Angeles",
      "Cardiology",
      "smith@example.com",
      "0987654321"
    );
    contract.caller = "ST2AUTH";
    const result = contract.verifyUser(0);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const user = contract.getUser(0);
    expect(user?.verified).toBe(true);
  });

  it("rejects verification by non-authority", () => {
    contract.setVerificationAuthority("ST2AUTH");
    const proofHash = new Uint8Array(32).fill(0);
    contract.registerUser(
      "doctor",
      proofHash,
      "Dr. Smith",
      "Los Angeles",
      "Cardiology",
      "smith@example.com",
      "0987654321"
    );
    const result = contract.verifyUser(0);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("updates profile successfully", () => {
    contract.setVerificationAuthority("ST2AUTH");
    const proofHash = new Uint8Array(32).fill(0);
    contract.registerUser(
      "patient",
      proofHash,
      "John Doe",
      "New York",
      null,
      "john@example.com",
      "1234567890"
    );
    const result = contract.updateProfile(
      "Jane Doe",
      "Boston",
      null,
      "jane@example.com",
      "9876543210"
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const user = contract.getUser(0);
    expect(user?.name).toBe("Jane Doe");
    expect(user?.location).toBe("Boston");
    expect(user?.email).toBe("jane@example.com");
    expect(user?.phone).toBe("9876543210");
  });

  it("rejects update by non-owner", () => {
    contract.setVerificationAuthority("ST2AUTH");
    const proofHash = new Uint8Array(32).fill(0);
    contract.registerUser(
      "patient",
      proofHash,
      "John Doe",
      "New York",
      null,
      "john@example.com",
      "1234567890"
    );
    contract.caller = "ST3FAKE";
    const result = contract.updateProfile(
      "Jane Doe",
      "Boston",
      null,
      "jane@example.com",
      "9876543210"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_USER_NOT_FOUND);
  });

  it("checks if user is registered", () => {
    contract.setVerificationAuthority("ST2AUTH");
    const proofHash = new Uint8Array(32).fill(0);
    contract.registerUser(
      "patient",
      proofHash,
      "John Doe",
      "New York",
      null,
      "john@example.com",
      "1234567890"
    );
    expect(contract.isRegistered("ST1TEST")).toBe(true);
    expect(contract.isRegistered("ST3FAKE")).toBe(false);
  });

  it("checks if user is doctor", () => {
    contract.setVerificationAuthority("ST2AUTH");
    const proofHash = new Uint8Array(32).fill(0);
    contract.registerUser(
      "doctor",
      proofHash,
      "Dr. Smith",
      "Los Angeles",
      "Cardiology",
      "smith@example.com",
      "0987654321"
    );
    contract.caller = "ST2AUTH";
    contract.verifyUser(0);
    expect(contract.isDoctor("ST1TEST")).toBe(true);
  });

  it("sets registration fee successfully", () => {
    const result = contract.setRegistrationFee(1000);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.registrationFee).toBe(1000);
  });

  it("rejects setting fee by non-admin", () => {
    contract.caller = "ST3FAKE";
    const result = contract.setRegistrationFee(1000);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("gets user count correctly", () => {
    contract.setVerificationAuthority("ST2AUTH");
    const proofHash = new Uint8Array(32).fill(0);
    contract.registerUser(
      "patient",
      proofHash,
      "John Doe",
      "New York",
      null,
      "john@example.com",
      "1234567890"
    );
    contract.caller = "ST4OTHER";
    contract.registerUser(
      "doctor",
      proofHash,
      "Dr. Smith",
      "Los Angeles",
      "Cardiology",
      "smith@example.com",
      "0987654321"
    );
    const result = contract.getUserCount();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(2);
  });

  it("rejects invalid role", () => {
    contract.setVerificationAuthority("ST2AUTH");
    const proofHash = new Uint8Array(32).fill(0);
    const result = contract.registerUser(
      "invalid",
      proofHash,
      "John Doe",
      "New York",
      null,
      "john@example.com",
      "1234567890"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_ROLE);
  });

  it("rejects invalid proof hash length", () => {
    contract.setVerificationAuthority("ST2AUTH");
    const proofHash = new Uint8Array(31).fill(0);
    const result = contract.registerUser(
      "patient",
      proofHash,
      "John Doe",
      "New York",
      null,
      "john@example.com",
      "1234567890"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_PROOF_HASH);
  });

  it("rejects empty name", () => {
    contract.setVerificationAuthority("ST2AUTH");
    const proofHash = new Uint8Array(32).fill(0);
    const result = contract.registerUser(
      "patient",
      proofHash,
      "",
      "New York",
      null,
      "john@example.com",
      "1234567890"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_NAME);
  });
});