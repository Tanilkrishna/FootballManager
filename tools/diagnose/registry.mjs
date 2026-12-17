export class CheckRegistry {
  constructor() {
    this.checks = new Map();
    this.modes = new Map();
  }

  registerCheck(check) {
    if (!check?.id || typeof check.run !== 'function') {
      throw new Error('Invalid check registration: missing id or run().');
    }
    this.checks.set(check.id, check);
  }

  registerMode(name, { description, checkIds }) {
    this.modes.set(name, { name, description, checkIds });
  }

  getCheck(id) {
    return this.checks.get(id);
  }

  getMode(name) {
    return this.modes.get(name);
  }

  listModes() {
    return Array.from(this.modes.values());
  }

  listChecks() {
    return Array.from(this.checks.values()).map(({ id, name, category, workspace, mandatory }) => ({
      id,
      name,
      category,
      workspace,
      mandatory: mandatory !== false,
    }));
  }
}
