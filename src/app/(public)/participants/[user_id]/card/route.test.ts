import { beforeEach, describe, expect, it, vi } from "vitest";

const profileCardResponse = vi.fn();

vi.mock("@/features/participant-profile/share-kit/card-image", () => ({
  profileCardResponse: (...args: unknown[]) => profileCardResponse(...args),
}));

import { GET } from "./route";

const USER_ID = "00000000-0000-4000-8000-000000000001";

describe("GET /participants/[user_id]/card", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("forwards user_id, size query param, and request url to profileCardResponse", async () => {
    profileCardResponse.mockResolvedValueOnce(new Response("png", { status: 200 }));
    const url = `https://marketplace.divizyon.dev/participants/${USER_ID}/card?size=square`;

    const response = await GET(new Request(url), {
      params: Promise.resolve({ user_id: USER_ID }),
    });

    expect(response.status).toBe(200);
    expect(profileCardResponse).toHaveBeenCalledWith(USER_ID, "square", url);
  });
});
