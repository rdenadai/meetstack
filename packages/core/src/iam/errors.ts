export class IamError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(message: string, code: string, statusCode = 400) {
    super(message);
    this.name = "IamError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export class BootstrapAlreadyCompletedError extends IamError {
  constructor() {
    super(
      "O bootstrap inicial do administrador já foi concluído.",
      "BOOTSTRAP_ALREADY_COMPLETED",
      409,
    );
  }
}

export class InvalidCredentialsError extends IamError {
  constructor() {
    super("Credenciais inválidas.", "INVALID_CREDENTIALS", 401);
  }
}

export class AccountDisabledError extends IamError {
  constructor() {
    super("Conta desativada ou bloqueada.", "ACCOUNT_DISABLED", 403);
  }
}

export class UnauthorizedSessionError extends IamError {
  constructor(message = "Autenticação necessária.") {
    super(message, "UNAUTHORIZED", 401);
  }
}

export class ForbiddenIamError extends IamError {
  constructor(message = "Acesso negado.") {
    super(message, "FORBIDDEN", 403);
  }
}

export class UserNotFoundError extends IamError {
  constructor() {
    super("Usuário não encontrado.", "USER_NOT_FOUND", 404);
  }
}

export class EmailAlreadyExistsError extends IamError {
  constructor() {
    super("E-mail já cadastrado.", "EMAIL_ALREADY_EXISTS", 409);
  }
}

export class UsernameAlreadyExistsError extends IamError {
  constructor() {
    super("Nome de usuário já cadastrado.", "USERNAME_ALREADY_EXISTS", 409);
  }
}

export class InvalidResetTokenError extends IamError {
  constructor() {
    super(
      "Token de recuperação inválido ou expirado.",
      "INVALID_RESET_TOKEN",
      400,
    );
  }
}

export class LastAdminProtectionError extends IamError {
  constructor() {
    super(
      "Não é possível desativar ou rebaixar o último administrador ativo.",
      "LAST_ADMIN_PROTECTED",
      409,
    );
  }
}
