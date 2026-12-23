import { describe, expect, test } from "bun:test";
import type { ArgumentsHost } from "@nestjs/common";
import { BadRequestException, HttpException, HttpStatus } from "@nestjs/common";
import type { ApiResponse } from "@wire/types";
import { ApiExceptionFilter } from "./api-exception.filter.js";

function host(): { host: ArgumentsHost; body: () => ApiResponse<null> } {
  let captured: ApiResponse<null> | undefined;
  const res = {
    setHeader: () => undefined,
    status: () => res,
    json: (body: ApiResponse<null>) => {
      captured = body;
      return res;
    },
  };
  const req = { requestId: "req_test" };
  const argumentsHost = {
    switchToHttp: () => ({
      getResponse: () => res,
      getRequest: () => req,
    }),
  } as unknown as ArgumentsHost;
  return {
    host: argumentsHost,
    body: () => {
      if (!captured) {
        throw new Error("response body was never captured");
      }
      return captured;
    },
  };
}

describe("ApiExceptionFilter", () => {
  test("a bare Error never reaches the client", () => {
    const filter = new ApiExceptionFilter();
    const { host: h, body } = host();
    filter.catch(new Error("password=hunter2 at postgres://user:pw@host"), h);

    const result = body();
    expect(result.error?.code).toBe("INTERNAL_ERROR");
    expect(result.error?.message).toBe("An unexpected error occurred.");
    expect(JSON.stringify(result)).not.toContain("hunter2");
  });

  test("a 5xx HttpException from a library is generic-ized, not passed through", () => {
    const filter = new ApiExceptionFilter();
    const { host: h, body } = host();
    filter.catch(
      new HttpException(
        'relation "secret_table" does not exist',
        HttpStatus.INTERNAL_SERVER_ERROR
      ),
      h
    );

    const result = body();
    expect(result.error?.code).toBe("INTERNAL_ERROR");
    expect(result.error?.message).toBe("An unexpected error occurred.");
    expect(JSON.stringify(result)).not.toContain("secret_table");
  });

  test("a 4xx HttpException's own message is returned as-is", () => {
    const filter = new ApiExceptionFilter();
    const { host: h, body } = host();
    filter.catch(new BadRequestException("Fixed, human-authored message."), h);

    const result = body();
    expect(result.error?.code).toBe("VALIDATION_ERROR");
    expect(result.error?.message).toBe("Fixed, human-authored message.");
  });
});
