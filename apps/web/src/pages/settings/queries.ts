import { graphql } from '../../gql';

export const SettingsQuery = graphql(`
  query Settings {
    me {
      id
      name
      email
      signInMethods
      homeCurrency
      language
    }
  }
`);

/** Saves every setting on the page at once; a new setting is one more field on the input. */
export const UpdateProfileDocument = graphql(`
  mutation UpdateProfile($input: UpdateProfileInput!) {
    updateProfile(input: $input) {
      id
      name
      homeCurrency
      language
    }
  }
`);
