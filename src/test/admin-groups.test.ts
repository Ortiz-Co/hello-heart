import { describe, expect, it } from "vitest";
import { matchAdminGroup } from "@/lib/admin-groups";

const groups = [
  { id: "hello-heart", code: "1111" },
  { id: "hello-heart-cr", code: "2222" },
  { id: "no-code", code: null },
];
const same = (a: string, b: string) => a === b;

describe("admin codes open separate admin areas", () => {
  it("1111 opens the original admin area", () => {
    expect(matchAdminGroup("1111", groups, same)?.id).toBe("hello-heart");
  });
  it("2222 opens the Hello Heart CR admin area", () => {
    expect(matchAdminGroup("2222", groups, same)?.id).toBe("hello-heart-cr");
  });
  it("a wrong code opens nothing", () => {
    expect(matchAdminGroup("0000", groups, same)).toBeNull();
  });
});

describe("shop codes open separate shops", () => {
  const shops = [
    { client_id: "hello-heart", code: "2980" },
    { client_id: "hello-heart-cr", code: "3333" },
  ];
  it("2980 opens the Hello Heart shop", () => {
    expect(matchAdminGroup("2980", shops, same)?.client_id).toBe("hello-heart");
  });
  it("3333 opens the Hello Heart CR shop", () => {
    expect(matchAdminGroup("3333", shops, same)?.client_id).toBe("hello-heart-cr");
  });
  it("a wrong code opens no shop", () => {
    expect(matchAdminGroup("2222", shops, same)).toBeNull();
  });
});
