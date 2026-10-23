import { Global, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfigService } from '../config/app-config';
import { NodeEnv } from '../config/env.validation';
import { DisabledMailSender } from './disabled-mail-sender';
import { MAIL_SENDER, type MailSender } from '../../shared/application/mail-sender';
import { SmtpMailSender } from './smtp-mail-sender';

@Global()
@Module({
  providers: [
    {
      provide: MAIL_SENDER,
      inject: [ConfigService],
      useFactory: (config: AppConfigService): MailSender => {
        const host = config.get('SMTP_HOST', { infer: true });
        const environment = config.get('NODE_ENV', { infer: true });
        if (!host) {
          if (environment === NodeEnv.Production) {
            new Logger('Mail').warn(
              'SMTP_HOST ausente: convites e recuperação de acesso sem email',
            );
          }
          return new DisabledMailSender(environment === NodeEnv.Development);
        }
        return new SmtpMailSender({
          host,
          port: config.get('SMTP_PORT', { infer: true }),
          secure: config.get('SMTP_SECURE', { infer: true }),
          user: config.get('SMTP_USER', { infer: true }),
          password: config.get('SMTP_PASSWORD', { infer: true }),
          from: config.get('MAIL_FROM', { infer: true }),
        });
      },
    },
  ],
  exports: [MAIL_SENDER],
})
export class MailModule {}
