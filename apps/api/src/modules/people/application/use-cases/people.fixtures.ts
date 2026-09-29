import type { Page, PageRequest } from '../../../../core/pagination/page';
import { toPage } from '../../../../core/pagination/page';
import { PersonUnit, type RelationType } from '../../domain/entities/person-unit';
import type { Request } from '../../domain/entities/request';
import type {
  CreatePersonInput,
  PersonDirectory,
  PersonView,
  UpdatePersonContactInput,
} from '../ports/person-directory';
import type { PersonUnitRepository } from '../ports/person-unit.repository';
import type { RequestFilter, RequestRepository } from '../ports/request.repository';
import type { ResidentFilter, ResidentQuery, ResidentRow } from '../ports/resident-query';
import type { UnitDirectory, UnitView } from '../ports/unit-directory';

export function linkFor(
  personId: string,
  unitId: string,
  relationType: RelationType,
  startDate = '2026-01-01',
): PersonUnit {
  return PersonUnit.link({
    personId,
    unitId,
    relationType,
    startDate: new Date(`${startDate}T00:00:00Z`),
  });
}

export class InMemoryPersonUnitRepository implements PersonUnitRepository {
  readonly saved: PersonUnit[] = [];

  constructor(
    private readonly links: PersonUnit[] = [],
    private readonly unitsByUser: Record<string, string[]> = {},
  ) {}

  findByPerson(personId: string): Promise<PersonUnit[]> {
    return Promise.resolve(this.links.filter((link) => link.personId === personId));
  }

  findActiveByPersonAndUnit(personId: string, unitId: string): Promise<PersonUnit | null> {
    const found = this.links.find(
      (link) => link.personId === personId && link.unitId === unitId && !link.endDate,
    );
    return Promise.resolve(found ?? null);
  }

  findUnitIdsForUser(userId: string): Promise<string[]> {
    return Promise.resolve(this.unitsByUser[userId] ?? []);
  }

  save(link: PersonUnit): Promise<void> {
    if (!this.links.includes(link)) this.links.push(link);
    this.saved.push(link);
    return Promise.resolve();
  }
}

export class InMemoryPersonDirectory implements PersonDirectory {
  readonly created: PersonView[] = [];
  readonly updates: UpdatePersonContactInput[] = [];
  private counter = 0;

  constructor(
    private readonly people: PersonView[] = [],
    private readonly byCpf: Record<string, string> = {},
    private readonly byUser: Record<string, string> = {},
  ) {}

  findById(personId: string, tenantId: string): Promise<PersonView | null> {
    const found = this.people.find(
      (person) => person.id === personId && person.tenantId === tenantId,
    );
    return Promise.resolve(found ?? null);
  }

  findByCpf(cpf: string, tenantId: string): Promise<PersonView | null> {
    const personId = this.byCpf[cpf.replace(/\D/g, '')];
    return personId ? this.findById(personId, tenantId) : Promise.resolve(null);
  }

  findByUserId(userId: string): Promise<PersonView | null> {
    const personId = this.byUser[userId];
    return Promise.resolve(this.people.find((person) => person.id === personId) ?? null);
  }

  create(input: CreatePersonInput): Promise<PersonView> {
    this.counter += 1;
    const person: PersonView = {
      id: `person-new-${this.counter}`,
      tenantId: input.tenantId,
      fullName: input.fullName,
      phone: input.phone,
      cpfLast4: input.cpf?.slice(-4),
    };
    this.people.push(person);
    this.created.push(person);
    return Promise.resolve(person);
  }

  updateContact(input: UpdatePersonContactInput): Promise<PersonView> {
    this.updates.push(input);
    const person = this.people.find((item) => item.id === input.personId);
    if (!person) return Promise.reject(new Error('person not found'));
    if (input.fullName) person.fullName = input.fullName;
    if (input.phone) person.phone = input.phone;
    return Promise.resolve(person);
  }
}

export class InMemoryUnitDirectory implements UnitDirectory {
  constructor(private readonly units: Record<string, string> = { 'unit-1': 'cond-1' }) {}

  findInCondominium(unitId: string, condominiumId: string): Promise<UnitView | null> {
    return Promise.resolve(
      this.units[unitId] === condominiumId ? { id: unitId, identifier: unitId } : null,
    );
  }
}

export class InMemoryRequestRepository implements RequestRepository {
  readonly saved: Request[] = [];

  constructor(private readonly requests: Request[] = []) {}

  findByIdForCondominium(id: string, condominiumId: string): Promise<Request | null> {
    const found = this.requests.find(
      (request) => request.id === id && request.condominiumId === condominiumId,
    );
    return Promise.resolve(found ?? null);
  }

  findPage(filter: RequestFilter, page: PageRequest): Promise<Page<Request>> {
    const matching = this.requests.filter(
      (request) =>
        request.condominiumId === filter.condominiumId &&
        (filter.status === undefined || request.status === filter.status) &&
        (filter.requestedByUserId === undefined ||
          request.requestedByUserId === filter.requestedByUserId),
    );
    return Promise.resolve(toPage(matching, matching.length, page));
  }

  save(request: Request): Promise<void> {
    if (!this.requests.includes(request)) this.requests.push(request);
    this.saved.push(request);
    return Promise.resolve();
  }
}

export class RecordingResidentQuery implements ResidentQuery {
  lastFilter?: ResidentFilter;

  findPage(filter: ResidentFilter, page: PageRequest): Promise<Page<ResidentRow>> {
    this.lastFilter = filter;
    return Promise.resolve(toPage([], 0, page));
  }
}
