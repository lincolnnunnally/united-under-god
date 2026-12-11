import assert from "node:assert/strict";
import test from "node:test";
import { privateAddress } from "./public-address.ts";

test("private, loopback and link-local addresses are refused; public ones pass", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1", "not-an-ip"]) {
    assert.equal(privateAddress(ip), true, ip);
  }
  for (const ip of ["8.8.8.8", "104.16.1.1", "172.32.0.1", "2606:4700::1111"]) {
    assert.equal(privateAddress(ip), false, ip);
  }
});
