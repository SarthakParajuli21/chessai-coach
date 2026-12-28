export const coachLevels = ['beginner', 'intermediate', 'advanced'] as const
export type CoachLevel = (typeof coachLevels)[number]
