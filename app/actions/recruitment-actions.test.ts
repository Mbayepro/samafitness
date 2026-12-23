import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { submitApplicationAction } from "./recruitment-actions";
import { resetRateLimitStore } from "@/lib/rate-limit";
import { isRecruitmentOpen } from "@/lib/recruitment-config";

vi.mock("@/lib/candidates-store", () => ({
  saveCandidate: vi.fn().mockImplementation((c) => Promise.resolve({ id: "mock_cand_1", ...c })),
  getCandidates: vi.fn().mockResolvedValue([]),
  getCandidateCvById: vi.fn().mockResolvedValue(null),
  uploadCandidateCvToStorage: vi.fn().mockResolvedValue(null),
  updateCandidateStatus: vi.fn().mockResolvedValue(true),
  updateCandidateNotes: vi.fn().mockResolvedValue(true),
  deleteCandidate: vi.fn().mockResolvedValue(true),
}));

vi.mock("@/lib/recruitment-email", () => ({
  sendCandidateNotificationEmail: vi.fn().mockResolvedValue({ sent: true, to: "sambafitness5@gmail.com" }),
  sendCandidateConfirmationEmail: vi.fn().mockResolvedValue(true),
}));

describe("submitApplicationAction", () => {
  beforeEach(() => {
    resetRateLimitStore();
    vi.clearAllMocks();
    // Fige l'horloge pendant la fenêtre officielle d'ouverture (1er - 20 décembre 2026)
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-12-10T10:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("rejette un formulaire sans consentement à la politique de confidentialité", async () => {
    const formData = new FormData();
    formData.set("full_name", "Amadou Sow");
    formData.set("phone", "+221 78 957 35 53");
    formData.set("position", "coach");
    formData.set("city", "Ndioum");
    formData.set("experience", "1 à 2 ans d'expérience");
    formData.set("availability", "Immédiate");

    const result = await submitApplicationAction({ success: false }, formData);
    expect(result.success).toBe(false);
    expect(result.errors?.consent_privacy).toBeDefined();
  });

  it("rejette un formulaire avec des champs manquants", async () => {
    const formData = new FormData();
    formData.set("consent_privacy", "on");
    formData.set("full_name", "");
    formData.set("phone", "123");
    formData.set("position", "invalid_pos");

    const result = await submitApplicationAction({ success: false }, formData);
    expect(result.success).toBe(false);
    expect(result.errors).toBeDefined();
    expect(result.errors?.full_name).toBeDefined();
    expect(result.errors?.phone).toBeDefined();
  });

  it("valide, enregistre une candidature complète et déclenche l'accusé de réception candidat", async () => {
    const formData = new FormData();
    formData.set("consent_privacy", "on");
    formData.set("full_name", "Amadou Sow");
    formData.set("phone", "+221 78 957 35 53");
    formData.set("whatsapp", "789573553");
    formData.set("email", "amadou.sow@gmail.com");
    formData.set("position", "coach");
    formData.set("city", "Ndioum");
    formData.set("experience", "1 à 2 ans d'expérience");
    formData.set("availability", "Immédiate");
    formData.set("message", "Très motivé pour encadrer les membres en musculation.");

    const result = await submitApplicationAction({ success: false }, formData);
    expect(result.success).toBe(true);
    expect(result.candidateId).toBe("mock_cand_1");
    expect(result.message).toContain("amadou.sow@gmail.com");

    const { sendCandidateNotificationEmail, sendCandidateConfirmationEmail } = await import(
      "@/lib/recruitment-email"
    );
    expect(sendCandidateNotificationEmail).toHaveBeenCalledTimes(1);
    expect(sendCandidateConfirmationEmail).toHaveBeenCalledTimes(1);
  });

  it("ferme automatiquement les candidatures après le 20 décembre 2026 à 23h59:59 UTC", async () => {
    expect(isRecruitmentOpen(Date.parse("2026-12-20T23:59:59Z"))).toBe(true);
    expect(isRecruitmentOpen(Date.parse("2026-12-21T00:00:00Z"))).toBe(false);

    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-21T08:00:00Z"));

    const formData = new FormData();
    formData.set("full_name", "Candidat Tardif");
    formData.set("phone", "+221 77 123 45 67");
    formData.set("position", "coach");
    formData.set("city", "Ndioum");
    formData.set("experience", "1 à 2 ans d'expérience");
    formData.set("availability", "Immédiate");

    const result = await submitApplicationAction({ success: false }, formData);
    expect(result.success).toBe(false);
    expect(result.message).toMatch(/20 décembre 2026/);
  });

  it("bloque les robots spams via le honeypot", async () => {
    const formData = new FormData();
    formData.set("full_name", "Robot Spammer");
    formData.set("phone", "+221 78 957 35 53");
    formData.set("position", "coach");
    formData.set("website_hp", "spam_value");

    const result = await submitApplicationAction({ success: false }, formData);
    expect(result.success).toBe(true);
    const { saveCandidate } = await import("@/lib/candidates-store");
    expect(saveCandidate).not.toHaveBeenCalled();
  });
});

