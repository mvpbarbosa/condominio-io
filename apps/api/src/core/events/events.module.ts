import { Global, Module } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { DOMAIN_EVENT_PUBLISHER } from '../../shared/application/domain-event-publisher';
import { EventEmitterDomainEventPublisher } from './event-emitter-domain-event-publisher';

@Global()
@Module({
  imports: [EventEmitterModule.forRoot()],
  providers: [{ provide: DOMAIN_EVENT_PUBLISHER, useClass: EventEmitterDomainEventPublisher }],
  exports: [DOMAIN_EVENT_PUBLISHER],
})
export class EventsModule {}
