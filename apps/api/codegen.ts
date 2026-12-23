import type { CodegenConfig } from '@graphql-codegen/cli';

const prisma = '../../generated/prisma/client.js';
const models = '../models.js';

const config: CodegenConfig = {
  schema: 'schema.graphql',
  generates: {
    'src/graphql/__generated__/resolvers-types.ts': {
      plugins: ['typescript', 'typescript-resolvers'],
      config: {
        useTypeImports: true,
        enumsAsTypes: true,
        useIndexSignature: true,
        contextType: '../context.js#Context',
        scalars: { DateTime: 'Date', Date: 'Date' },
        mappers: {
          User: `${prisma}#User as UserModel`,
          AppVersions: `${models}#AppVersionsModel`,
          ApiToken: `${prisma}#ApiToken as ApiTokenModel`,
          Place: `${prisma}#Place as PlaceModel`,
          PlaceDetails: '../../places/google.js#PlaceDetails as PlaceDetailsModel',
          Trip: `${prisma}#Trip as TripModel`,
          TripMember: `${prisma}#TripMember as TripMemberModel`,
          Day: `${prisma}#Day as DayModel`,
          Activity: `${prisma}#Activity as ActivityModel`,
          Expense: `${models}#ExpenseModel`,
          TripCategory: `${prisma}#TripCategory as TripCategoryModel`,
          ExpenseSplit: `${models}#ExpenseSplitModel`,
          Balance: `${models}#BalanceModel`,
          Settlement: `${models}#SettlementModel`,
          ExpenseSummary: `${models}#ExpenseSummaryModel`,
          BudgetStatus: `${models}#BudgetStatusModel`,
          MySpending: `${models}#MySpendingModel`,
          SpendingStats: `${models}#SpendingStatsModel`,
          CategorySpending: `${models}#CategorySpendingModel`,
          DaySpending: `${models}#DaySpendingModel`,
          SpendingBucket: `${models}#SpendingBucketModel`,
          NotInAverage: `${models}#NotInAverageModel`,
          ProposalCounts: `${models}#ProposalCountsModel`,
          Booking: `${models}#BookingModel`,
          BookingSegment: `${prisma}#BookingSegment as BookingSegmentModel`,
          Attachment: `${prisma}#Attachment as AttachmentModel`,
          UpNext: `${models}#UpNextModel`,
          AgendaItem: `${models}#AgendaItemModel`,
          StayNight: `${models}#StayNightModel`,
          CarRentalDay: `${models}#CarRentalDayModel`,
          CarRentalDetails: `${models}#CarRentalDetailsModel`,
          BookingEntry: `${models}#BookingEntryModel`,
          DayPlan: `${models}#DayPlanModel`,
          PlanStop: `${models}#PlanStopModel`,
          DayArrangement: `${models}#DayArrangementModel`,
          Reminder: `${models}#ReminderModel`,
          ReminderPreferences: `${prisma}#ReminderPreference as ReminderPreferencesModel`,
          BookingDraft: `${models}#BookingDraftModel`,
          SegmentDraft: `${models}#SegmentDraftModel`,
        },
      },
    },
  },
};

export default config;
