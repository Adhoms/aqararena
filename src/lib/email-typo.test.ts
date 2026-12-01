import assert from "node:assert/strict";
import { test } from "node:test";
import { emailProblem, meantDomain } from "./email-typo";

const PATTERN = /^\S+@\S+\.\S+$/;

test("a well-known mistake in the domain is caught, in any case", () => {
  assert.equal(meantDomain("a@gamil.com"), "gmail.com");
  assert.equal(meantDomain("A@GAMIL.COM"), "gmail.com");
  assert.equal(meantDomain("a@yahooo.com"), "yahoo.com");
});

test("right addresses and other domains pass", () => {
  for (const ok of ["a@gmail.com", "a@hotmail.com", "a@aqararena.com", "a@mail.co", "a@constructor.com", "a@gmail.com.eg"]) assert.equal(emailProblem(ok, PATTERN), null, ok);
  assert.equal(meantDomain("constructor"), null);
});

test("the form's message", () => {
  assert.equal(emailProblem("not an email", PATTERN), "بريد إلكتروني غير صالح");
  assert.equal(emailProblem("a@gamil.com", PATTERN), "راجع الإيميل: قصدك gmail.com؟");
});
