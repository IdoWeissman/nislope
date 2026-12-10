import { graphql } from '../gql';

/** Booking writes, shared by the add, edit and detail screens. */

export const AddBookingDocument = graphql(`
  mutation AddBooking(
    $tripId: ID!
    $input: BookingInput!
    $source: BookingSource
    $attachmentIds: [ID!]
  ) {
    createBooking(tripId: $tripId, input: $input, source: $source, attachmentIds: $attachmentIds) {
      id
    }
  }
`);

export const EditBookingDocument = graphql(`
  mutation EditBooking($id: ID!, $input: BookingInput!) {
    updateBooking(id: $id, input: $input) {
      id
      status
    }
  }
`);

export const RemoveBookingDocument = graphql(`
  mutation RemoveBooking($id: ID!) {
    deleteBooking(id: $id)
  }
`);

export const RemoveAttachmentDocument = graphql(`
  mutation RemoveAttachment($id: ID!) {
    deleteAttachment(id: $id)
  }
`);

export const AttachDocument = graphql(`
  mutation AttachDocument($attachmentId: ID!, $bookingId: ID) {
    attachToBooking(attachmentId: $attachmentId, bookingId: $bookingId) {
      id
    }
  }
`);

export const ReadBookingTextDocument = graphql(`
  mutation ReadBookingText($tripId: ID!, $text: String!) {
    parseBookingText(tripId: $tripId, text: $text) {
      type
      title
      provider
      confirmationCode
      bookingUrl
      startLocal
      endLocal
      timeZone
      location
      address
      price
      currency
      travellers
      notes
      carRental {
        dropOffLocation
        dropOffAddress
        car
        gearbox
        drivers
        fuelPolicy
        insurance
        pickUpInstructions
      }
      fromSource
      toCheck
      source
      segments {
        carrier
        number
        fromCode
        fromName
        toCode
        toName
        departLocal
        arriveLocal
        departTz
        arriveTz
      }
    }
  }
`);
