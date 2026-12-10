// server/evolution/domain/errors.js
export class EvolutionError extends Error {
  constructor(message, status = 400, code = "evolution_error") {
    super(message);
    this.name = "EvolutionError";
    this.status = status;
    this.code = code;
  }
}

export function notFound(message = "Recurso não encontrado.") {
  return new EvolutionError(message, 404, "not_found");
}

export function forbidden(message = "Acesso negado.") {
  return new EvolutionError(message, 403, "forbidden");
}

export function conflict(message = "Operação não permitida no estado atual.") {
  return new EvolutionError(message, 409, "conflict");
}
