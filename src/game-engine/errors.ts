export class GameRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GameRuleError';
  }
}

export class InvalidTileError extends GameRuleError {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidTileError';
  }
}

export class InvalidGameSetupError extends GameRuleError {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidGameSetupError';
  }
}

export class InvalidRandomValueError extends GameRuleError {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidRandomValueError';
  }
}
