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

export class InvalidGameActionError extends GameRuleError {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidGameActionError';
  }
}

export class InvalidGameStateError extends GameRuleError {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidGameStateError';
  }
}
