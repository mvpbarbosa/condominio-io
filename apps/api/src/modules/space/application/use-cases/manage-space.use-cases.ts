import { Inject, Injectable } from '@nestjs/common';
import type { Page, PageRequest } from '../../../../core/pagination/page';
import { CLOCK, type Clock } from '../../../identity/application/ports/clock';
import {
  type ExceptionInput,
  type ScheduleException,
  type ScheduleInput,
  Space,
  type SpaceBlockEntry,
  SpaceStatus,
} from '../../domain/entities/space';
import {
  SpaceBlockConflictError,
  SpaceNameTakenError,
  SpaceNotFoundError,
} from '../../domain/errors';
import type { SpaceRulesChanges, SpaceRulesInput } from '../../domain/value-objects/space-rules';
import { DateRange } from '../../../../shared/domain/value-objects/date-range';
import { RESERVATION_OCCUPANCY, type ReservationOccupancy } from '../ports/reservation-occupancy';
import {
  SPACE_REPOSITORY,
  type SpaceFilter,
  type SpaceRepository,
} from '../ports/space.repository';

async function loadSpace(
  spaces: SpaceRepository,
  spaceId: string,
  condominiumId: string,
): Promise<Space> {
  const space = await spaces.findByIdForCondominium(spaceId, condominiumId);
  if (!space) {
    throw new SpaceNotFoundError();
  }
  return space;
}

export interface CreateSpaceCommand {
  condominiumId: string;
  name: string;
  type: string;
  rules: SpaceRulesInput;
  schedule?: ScheduleInput[];
}

@Injectable()
export class CreateSpaceUseCase {
  constructor(
    @Inject(SPACE_REPOSITORY) private readonly spaces: SpaceRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: CreateSpaceCommand): Promise<Space> {
    const space = Space.create({
      condominiumId: command.condominiumId,
      name: command.name,
      type: command.type,
      rules: command.rules,
      now: this.clock.now(),
    });
    if (command.schedule) {
      space.replaceSchedule(command.schedule);
    }
    if (await this.spaces.existsWithName(command.condominiumId, space.name)) {
      throw new SpaceNameTakenError();
    }

    await this.spaces.save(space);
    return space;
  }
}

export interface UpdateSpaceCommand {
  condominiumId: string;
  spaceId: string;
  name?: string;
  type?: string;
  rules?: SpaceRulesChanges;
  status?: SpaceStatus;
}

@Injectable()
export class UpdateSpaceUseCase {
  constructor(@Inject(SPACE_REPOSITORY) private readonly spaces: SpaceRepository) {}

  async execute(command: UpdateSpaceCommand): Promise<Space> {
    const space = await loadSpace(this.spaces, command.spaceId, command.condominiumId);
    space.update({ name: command.name, type: command.type, rules: command.rules });
    if (command.status === SpaceStatus.Inactive) space.deactivate();
    if (command.status === SpaceStatus.Active) space.activate();

    if (
      command.name !== undefined &&
      (await this.spaces.existsWithName(command.condominiumId, space.name, space.id))
    ) {
      throw new SpaceNameTakenError();
    }

    await this.spaces.save(space);
    return space;
  }
}

@Injectable()
export class ReplaceScheduleUseCase {
  constructor(@Inject(SPACE_REPOSITORY) private readonly spaces: SpaceRepository) {}

  async execute(command: {
    condominiumId: string;
    spaceId: string;
    entries: ScheduleInput[];
  }): Promise<Space> {
    const space = await loadSpace(this.spaces, command.spaceId, command.condominiumId);
    space.replaceSchedule(command.entries);
    await this.spaces.save(space);
    return space;
  }
}

@Injectable()
export class SetScheduleExceptionUseCase {
  constructor(@Inject(SPACE_REPOSITORY) private readonly spaces: SpaceRepository) {}

  async execute(command: {
    condominiumId: string;
    spaceId: string;
    exception: ExceptionInput;
  }): Promise<ScheduleException> {
    const space = await loadSpace(this.spaces, command.spaceId, command.condominiumId);
    const exception = space.setException(command.exception);
    await this.spaces.save(space);
    return exception;
  }
}

export interface BlockSpaceCommand {
  condominiumId: string;
  spaceId: string;
  userId: string;
  startAt: Date;
  endAt: Date;
  reason: string;
}

@Injectable()
export class BlockSpaceUseCase {
  constructor(
    @Inject(SPACE_REPOSITORY) private readonly spaces: SpaceRepository,
    @Inject(RESERVATION_OCCUPANCY) private readonly occupancy: ReservationOccupancy,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: BlockSpaceCommand): Promise<SpaceBlockEntry> {
    const space = await loadSpace(this.spaces, command.spaceId, command.condominiumId);
    const period = DateRange.create(command.startAt, command.endAt);

    const occupied = await this.occupancy.findOccupied(space.id, period);
    if (occupied.length > 0) {
      throw new SpaceBlockConflictError();
    }

    const block = space.block({
      startAt: period.startAt,
      endAt: period.endAt,
      reason: command.reason,
      createdBy: command.userId,
      now: this.clock.now(),
    });
    await this.spaces.save(space);
    return block;
  }
}

@Injectable()
export class GetSpaceUseCase {
  constructor(@Inject(SPACE_REPOSITORY) private readonly spaces: SpaceRepository) {}

  execute(spaceId: string, condominiumId: string): Promise<Space> {
    return loadSpace(this.spaces, spaceId, condominiumId);
  }
}

@Injectable()
export class ListSpacesUseCase {
  constructor(@Inject(SPACE_REPOSITORY) private readonly spaces: SpaceRepository) {}

  execute(filter: SpaceFilter, page: PageRequest): Promise<Page<Space>> {
    return this.spaces.findPage(filter, page);
  }
}
