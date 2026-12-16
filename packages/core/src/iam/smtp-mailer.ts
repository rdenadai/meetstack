import nodemailer, { type Transporter } from "nodemailer";
import type { PasswordResetMailer } from "./service.js";

export interface SmtpMailerConfig {
  host: string;
  port: number;
  from: string;
  user?: string;
  pass?: string;
  secure?: boolean;
}

export class SmtpPasswordResetMailer implements PasswordResetMailer {
  private readonly transporter: Transporter;
  private readonly from: string;

  constructor(config: SmtpMailerConfig) {
    this.from = config.from;
    this.transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure ?? config.port === 465,
      ...(config.user && config.pass
        ? { auth: { user: config.user, pass: config.pass } }
        : {}),
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 10000,
    });
  }

  async sendPasswordResetEmail(input: {
    to: string;
    name: string;
    resetUrl: string;
    expiresInMinutes: number;
  }): Promise<void> {
    try {
      await this.transporter.sendMail({
        from: this.from,
        to: input.to,
        subject: "MeetStack — Recuperação de senha",
        text: [
          `Olá ${input.name},`,
          "",
          "Recebemos uma solicitação para redefinir sua senha no MeetStack.",
          `Acesse o link abaixo (válido por ${input.expiresInMinutes} minutos, uso único):`,
          input.resetUrl,
          "",
          "Se você não solicitou esta alteração, ignore este e-mail.",
        ].join("\n"),
      });
    } catch {
      // Sanitize SMTP errors so credentials/host internals never leak to callers
      throw new Error("Falha ao enviar e-mail de recuperação via SMTP");
    }
  }
}

export function createSmtpMailerFromEnv(env: {
  SMTP_HOST?: string;
  SMTP_PORT?: number;
  SMTP_USER?: string;
  SMTP_PASS?: string;
  SMTP_FROM?: string;
}): PasswordResetMailer | undefined {
  if (!env.SMTP_HOST || !env.SMTP_PORT || !env.SMTP_FROM) {
    return undefined;
  }
  return new SmtpPasswordResetMailer({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    from: env.SMTP_FROM,
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
  });
}
