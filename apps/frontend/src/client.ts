import {
  ApolloClient,
  InMemoryCache,
  ApolloLink,
  HttpLink,
  DefaultOptions,
  TypePolicies,
} from "@apollo/client";

import env from "./env";
import { getMessagesFieldPolicy } from "./graphql/getMessages";

const defaultOptions: DefaultOptions = {
  query: {
    fetchPolicy: "no-cache",
  },
};

const backendService = new HttpLink({
  uri: env.VITE_BACKEND_API,
});

const mockService = new HttpLink({
  uri: "https://7a242248-52f7-476a-a60f-d64a2db3dd5b.mock.pstmn.io/graphql",
  headers: {
    "x-mock-match-request-body": "true",
  },
});

export const typePolicies: TypePolicies = {
  Query: {
    fields: {
      getMessages: getMessagesFieldPolicy,
    },
  },
  Submission: {
    keyFields: ["_id"],
    fields: {
      collaborators: {
        merge: false,
      },
    },
  },
  Collaborator: {
    keyFields: ["collaboratorID"],
  },
  PBACDefaults: {
    keyFields: ["role"],
  },
  Permission: {
    keyFields: false,
  },
  Notification: {
    keyFields: false,
  },
};

const cache = new InMemoryCache({ typePolicies });

const client = new ApolloClient({
  cache,
  defaultOptions,
  link: ApolloLink.split(
    (operation) => operation.getContext().clientName === "mockService",
    mockService,
    backendService
  ),
});

export default client;
