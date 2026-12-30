import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const source = readFileSync(resolve("src/omada-portal.js"), "utf8");

// Loads the portal script on a page with the given address and lets it sign in with a voucher.
const signIn = async (search, authReply) => {
  const location = {
    search,
    hostname: "wifi.example.com",
    href: `https://wifi.example.com/portal/entry/c/s/p${search}`,
    replace: vi.fn(),
  };
  const fakeWindow = { location };
  class Xhr {
    open(method, url) {
      this.url = url;
    }
    setRequestHeader() {}
    send() {
      this.readyState = 4;
      this.status = 200;
      this.responseText = JSON.stringify(
        this.url === "/portal/auth" ? authReply : { errorCode: 0, result: {} },
      );
      this.onreadystatechange();
    }
  }
  new Function("window", "location", "XMLHttpRequest", source)(
    fakeWindow,
    location,
    Xhr,
  );
  await fakeWindow.submitVoucherAuth("WIFI-1234");
  return location;
};

const query = (originUrl) => `?originUrl=${encodeURIComponent(originUrl)}`;

describe("Where a guest goes after signing in", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("goes back to the page they asked for", async () => {
    const location = await signIn(query("http://example.com/news"), {
      errorCode: 0,
    });
    expect(location.replace).toHaveBeenCalledWith("http://example.com/news");
  });

  it("prefers the page set on the controller", async () => {
    const location = await signIn(query("http://example.com/news"), {
      errorCode: 0,
      landingUrl: "https://altonaut.id/",
    });
    expect(location.replace).toHaveBeenCalledWith("https://altonaut.id/");
  });

  it.each(["javascript:alert(1)", " JavaScript:alert(1)", "data:text/html,x"])(
    "stays on the portal for %s",
    async (originUrl) => {
      const location = await signIn(query(originUrl), { errorCode: 0 });
      expect(location.replace).not.toHaveBeenCalled();
      expect(location.href).toContain("https://wifi.example.com/portal/");
    },
  );
});
