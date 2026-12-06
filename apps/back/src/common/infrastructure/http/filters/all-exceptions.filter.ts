import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from "@nestjs/common";
import type { FastifyReply, FastifyRequest } from "fastify";
import { log } from "evlog";
import { requestLogContext } from "../../logging/request-log-context";
import { ApplicationError } from "../../../domain/errors/application-error";
import type { FailureKind } from "../../../domain/errors/application-error";

const failureResponses = {
  conflict: { error: "Conflict", status: 409 },
  forbidden: { error: "Forbidden", status: 403 },
  integration: { error: "Internal Server Error", status: 500 },
  "invalid-input": { error: "Bad Request", status: 400 },
  "not-found": { error: "Not Found", status: 404 },
  unauthenticated: { error: "Unauthorized", status: 401 },
  unprocessable: { error: "Unprocessable Entity", status: 422 },
} satisfies Record<FailureKind, { status: number; error: string }>;

const failureOf = (exception: Error) => {
  if (exception instanceof ApplicationError) {
    const { status, error } = failureResponses[exception.kind];
    const coded = exception.detail.code !== undefined && exception.detail.code !== "";

    return {
      body: coded ? exception.detail : { error, statusCode: status, ...exception.detail },
      logMessage: undefined,
      status,
    };
  }

  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const response = exception.getResponse();

    return {
      body: response instanceof Object ? response : { message: response, statusCode: status },
      logMessage: "HTTP 5xx response",
      status,
    };
  }

  return {
    body: {
      message:
        "The server hit an unexpected error. Try again, or report this if it keeps happening.",
      statusCode: 500,
    },
    logMessage: "Unhandled exception",
    status: 500,
  };
};

@Catch()
export class AllExceptionsFilter implements ExceptionFilter<Error | HttpException> {
  catch(exception: Error | HttpException, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<FastifyReply>();

    if (response.sent) {
      return;
    }

    const { body, logMessage, status } = failureOf(exception);

    if (status >= 500) {
      log.error({
        component: AllExceptionsFilter.name,
        message: logMessage,
        ...requestLogContext(ctx.getRequest<FastifyRequest>()),
        error: exception instanceof Error ? exception : new Error(String(exception)),
        status,
      });
    }

    void response.status(status).send(body);
  }
}
