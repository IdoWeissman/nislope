import { graphql } from '../../gql';
import type { DayPlansQuery, ItineraryQuery } from '../../gql/graphql';

export const ItineraryDocument = graphql(`
  query Itinerary($id: ID!) {
    trip(id: $id) {
      id
      currency
      days {
        id
        date
        position
        activities {
          ...ItineraryActivity
        }
        bookingEntries {
          kind
          time
          plan {
            id
          }
          segment {
            id
            number
            fromCode
            fromName
            toCode
            departLocal
            arriveLocal
          }
          booking {
            id
            type
            title
            provider
            startLocal
            endLocal
            confirmationCode
            missingFields
            location
            address
            place {
              id
              googlePlaceId
              lat
              lng
            }
          }
        }
        carRental {
          day
          days
          isPickUp
          isDropOff
          booking {
            id
            title
            endLocal
          }
        }
        stay {
          night
          nights
          isCheckIn
          isCheckOut
          booking {
            id
            title
            startLocal
            endLocal
            place {
              id
              googlePlaceId
              lat
              lng
            }
          }
        }
      }
      unplannedActivities {
        ...ItineraryActivity
      }
    }
  }

  fragment ItineraryActivity on Activity {
    id
    title
    description
    link
    location
    startTime
    partOfDay
    durationMinutes
    costPerPerson
    createdBy {
      id
      name
    }
    ...PlanJoining
    booking {
      id
      type
      confirmationCode
      location
      address
      endLocal
      segments {
        id
        departLocal
        arriveLocal
      }
      place {
        id
        googlePlaceId
        lat
        lng
      }
    }
    place {
      id
      googlePlaceId
      lat
      lng
    }
  }
`);

/** In or out, for the viewer; null takes the answer back. */
export const SetJoiningDocument = graphql(`
  mutation SetJoining($activityId: ID!, $joining: Boolean) {
    setJoining(activityId: $activityId, joining: $joining) {
      id
      ...PlanJoining
    }
  }

  fragment PlanJoining on Activity {
    joining {
      id
      name
    }
    notJoining {
      id
      name
    }
    viewerJoining
  }
`);

export const MoveActivityDocument = graphql(`
  mutation MoveActivity($input: MoveActivityInput!) {
    moveActivity(input: $input) {
      id
      position
    }
  }
`);

export const AddActivityDocument = graphql(`
  mutation AddActivity($input: ProposeActivityInput!) {
    proposeActivity(input: $input) {
      id
    }
  }
`);

export const UpdateActivityDocument = graphql(`
  mutation UpdateActivity($input: UpdateActivityInput!) {
    updateActivity(input: $input) {
      ...ItineraryActivity
    }
  }
`);

export const RemoveActivityDocument = graphql(`
  mutation RemoveActivity($activityId: ID!) {
    removeActivity(activityId: $activityId)
  }
`);

export const RestoreActivityDocument = graphql(`
  mutation RestoreActivity($activityId: ID!) {
    restoreActivity(activityId: $activityId) {
      id
    }
  }
`);

/** Day plans load after the board, so the board never waits on travel times or opening hours. */
export const DayPlansDocument = graphql(`
  query DayPlans($id: ID!) {
    trip(id: $id) {
      id
      pace
      getAround
      days {
        id
        plan {
          ...DayPlanFields
        }
      }
    }
  }

  fragment DayPlanFields on DayPlan {
    stops {
      activity {
        id
        title
        startTime
        partOfDay
        durationMinutes
        booking {
          id
        }
        place {
          id
          googlePlaceId
          lat
          lng
        }
      }
      start
      end
      durationMinutes
      durationEstimated
      travel {
        ...Leg
      }
    }
    issues {
      kind
      message
      activityId
      blocking
    }
    travelMinutes
    startTime
    endTime
    backToStay {
      ...Leg
    }
    travelEstimated
    freeFrom
    freeUntil
  }

  fragment Leg on TravelLeg {
    minutes
    mode
    estimated
  }
`);

export const DayArrangementDocument = graphql(`
  query DayArrangement($tripId: ID!, $dayId: ID!) {
    trip(id: $tripId) {
      id
      day(id: $dayId) {
        id
        arrangement {
          better
          savedMinutes
          reason
          plan {
            ...DayPlanFields
          }
        }
      }
    }
  }
`);

export const ArrangeDayDocument = graphql(`
  mutation ArrangeDay($dayId: ID!) {
    arrangeDay(dayId: $dayId) {
      id
    }
  }
`);

export const UpdateTripPlanningDocument = graphql(`
  mutation UpdateTripPlanning($tripId: ID!, $pace: Pace!, $getAround: GetAround!) {
    updateTripPlanning(tripId: $tripId, pace: $pace, getAround: $getAround) {
      id
      pace
      getAround
    }
  }
`);

export type DayPlan = NonNullable<DayPlansQuery['trip']>['days'][number]['plan'];
export type TravelLeg = NonNullable<DayPlan['backToStay']>;
export type PlanIssue = DayPlan['issues'][number];
export type Day = NonNullable<ItineraryQuery['trip']>['days'][number];
export type ItineraryActivity = Day['activities'][number];
export const UNPLANNED = 'unplanned';
