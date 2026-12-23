import { describe } from "bun:test";
import { RuleTester } from "eslint";
import rule from "./no-caught-error-in-exception.js";

const tester = new RuleTester({
  languageOptions: { ecmaVersion: 2022, sourceType: "module" },
});

describe("no-caught-error-in-exception", () => {
  tester.run("no-caught-error-in-exception", rule, {
    valid: [
      `try {} catch (err) { throw new BadRequestException("Fixed message."); }`,
      `try {} catch (err) { logger.error(err.message); throw new BadRequestException("Fixed message."); }`,
      `throw new NotFoundException("No such thing.");`,
      `try {} catch (err) { throw new ApiException("RESOURCE_CONFLICT", "Already exists.", 409); }`,
      `try {} catch (err) { throw new BadRequestException("Fixed message.", { cause: err }); }`,
      `promise.catch((err) => { throw new BadRequestException(isUniqueViolation(err) ? "Duplicate." : "Failed."); });`,
    ],
    invalid: [
      {
        code: "try {} catch (err) { throw new BadRequestException(err.message); }",
        errors: 1,
      },
      {
        code: "try {} catch (err) { throw new BadRequestException(err); }",
        errors: 1,
      },
      {
        code: `try {} catch (err) { throw new ApiException("RESOURCE_CONFLICT", err.message, 409); }`,
        errors: 1,
      },
      {
        // biome-ignore lint/suspicious/noTemplateCurlyInString: this string is source code under test, not a template literal
        code: "try {} catch (err) { throw new BadRequestException(`failed: ${err.message}`); }",
        errors: 1,
      },
      {
        code: "try {} catch (err) { throw new BadRequestException(String(err)); }",
        errors: 1,
      },
      {
        code: "try {} catch (err) { const msg = err.message; throw new BadRequestException(msg); }",
        errors: 1,
      },
      {
        code: "promise.catch((err) => { throw new BadRequestException(err.message); });",
        errors: 1,
      },
      {
        code: `try {} catch (err) { throw new ApiException("RESOURCE_CONFLICT", "Conflict.", 409, [{ field: "id", code: "DUP", message: err.message }]); }`,
        errors: 1,
      },
    ],
  });
});
