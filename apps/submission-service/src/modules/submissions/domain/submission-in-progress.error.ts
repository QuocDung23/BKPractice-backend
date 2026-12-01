/**
 * SUB-002-FR-024: a learner keeps at most one official attempt awaiting a verdict per problem.
 * Raised for the request that loses that slot, either at the pre-check or at the unique index.
 */
export class SubmissionInProgressError extends Error {
  constructor() {
    super('An official submission for this user and problem is still awaiting a verdict');
    this.name = 'SubmissionInProgressError';
  }
}
