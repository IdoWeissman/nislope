import { graphql } from '../../gql';

/** Everything the Overview shows for a trip, but the day's agenda. */
export const TripOverviewDocument = graphql(`
  query TripOverview($id: ID!) {
    trip(id: $id) {
      id
      days {
        id
        date
        position
      }
      upNext {
        startsAt
        booking {
          id
          type
          title
          provider
          confirmationCode
          bookingUrl
          startLocal
          endLocal
          location
          address
          travellers
          attachments {
            id
          }
        }
        segment {
          id
          number
          fromCode
          fromName
          toCode
          toName
          departsAt
          arrivesAt
          departLocal
          arriveLocal
        }
      }
      reminders(limit: 6) {
        key
        kind
        title
        body
        fireAt
        targetAt
        booking {
          id
        }
      }
      setup {
        hasBookings
        hasInvited
        hasExpenses
        hidden
      }
      expenseSummary {
        total
        viewerBalance
        viewerPaid
        expenseCount
        budget {
          remaining
          perDay
          leftToday
        }
      }
      mySpending {
        budget {
          remaining
          perDay
          leftToday
        }
      }
    }
  }
`);
