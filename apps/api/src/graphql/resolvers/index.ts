import { DateResolver, DateTimeResolver } from 'graphql-scalars';
import type { Resolvers } from '../__generated__/resolvers-types.js';
import { apiTokenResolvers } from './apiTokens.js';
import { placeResolvers } from './places.js';
import { planningResolvers } from './planning.js';
import { activityResolvers } from './activities.js';
import { accountResolvers } from './account.js';
import { authResolvers } from './auth.js';
import { categoryResolvers } from './categories.js';
import { bookingResolvers } from './bookings.js';
import { expenseResolvers } from './expenses.js';
import { memberResolvers } from './members.js';
import { profileResolvers } from './profile.js';
import { tripResolvers } from './trips.js';

const parts: Resolvers[] = [
  authResolvers,
  accountResolvers,
  profileResolvers,
  tripResolvers,
  activityResolvers,
  expenseResolvers,
  categoryResolvers,
  memberResolvers,
  bookingResolvers,
  apiTokenResolvers,
  placeResolvers,
  planningResolvers,
];

/** Shallow-merges resolver maps per type. */
export const resolvers: Resolvers = parts.reduce<Resolvers>(
  (acc, part) => {
    for (const [type, fields] of Object.entries(part)) {
      const key = type as keyof Resolvers;
      acc[key] = { ...(acc[key] as object), ...(fields as object) } as never;
    }
    return acc;
  },
  { Date: DateResolver, DateTime: DateTimeResolver },
);
