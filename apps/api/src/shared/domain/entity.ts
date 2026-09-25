export abstract class Entity<Id extends string = string> {
  protected constructor(readonly id: Id) {}

  equals(other: Entity<Id> | undefined): boolean {
    return other instanceof Entity && other.id === this.id;
  }
}
