# CRDC DataHub Backend

Last Updated: 06 June 2023

[GitHub Repository](https://github.com/CBIIT/crdc-datahub-backend)  

## Contents

 - [Introduction](#introduction)
 - [Prerequisites](#prerequisites)
 - [Configuring Environment Variables](#configuring-environment-variables)
   - [List of Environment Variables](#list-of-environment-variables)
   - [Creating a .env File](#creating-a-env-file)
 - [Running the CRDC DataHub Backend API](#running-the-crdc-datahub-backend-api)
 - [List of API Endpoints](#list-of-api-endpoints)
 - [DocumentDB + Mongoose Compatibility Reference](docs/documentdb-mongoose-compatibility.md)
 - [Manual archive cleanup](docs/archive-manual-cleanup.md)

## Introduction

This API is used to store and query data related to the CRDC DataHub pre-submission form workflow.

## Prerequisites

 - Node.js version >= 20.19.0 is installed on the runtime environment (required by Mongoose 9)
 - A DocumentDB cluster is accessible, running, and a user has been created for this API

## Configuring Environment Variables

Environment variables can either be set in the runtime environment or specified using a .env file.

### List of Environment Variables

 - **VERSION** - The API version
 - **DATE** - The date that the API was built
 - **DOCDB_USERNAME** - The DocumentDB username for this API connection
 - **DOCDB_PASSWORD** - The DocumentDB password for this API connection
 - **DOCDB_ENDPOINT** - The DocumentDB cluster host address
 - **DOCDB_PORT** - The DocumentDB connection port (defaults to 27017)
 - **DOCDB_DB_NAME** - The DocumentDB database name (also sets `DATABASE_NAME`)
 - **DOCDB_TLS** - TLS for DocumentDB; on when unset. Set `false` only for local non-TLS DocumentDB-compatible Mongo.
 - **DOCDB_CA_FILE** - Optional CA path; defaults to `resources/aws-documentdb-certificate/global-bundle.pem`
 - **SESSION_SECRET** - A session secret key, this must match in all services that will share a session
 - **SESSION_TIMEOUT_SECONDS** - The number of seconds before a session created or updated by this service will expire
 - **EMAIL_SMTP_HOST**: email server hostname
 - **EMAIL_SMTP_PORT**: email server port number
 - **EMAIL_USER**: email server's username as an additional parameter
 - **EMAIL_PASSWORD**: email server's password as an additional parameter
 - **EMAIL_URL**: the website URL in the email template sent to the user.
 - **EMAILS_ENABLED**: If not set to "true", then the email notifications will be disabled
 - **SCHEDULE_JOB**: Set a time expression to schedule a cron job
 - **SUBMISSION_DOC_URL**: Set the url for submission documentation
 - **DASHBOARD_SESSION_TIMEOUT**: Set the timeout for AWS QuickSight dashboard by default 30 minutes

**Hidden data models**: whether a data model is hidden is determined by the `isHidden` flag of that model in the model manifest (`content.json` in the `crdc-datahub-models` repo). The URL is built from the `MODEL_CONTENT` configuration document (`repo_url` and `content_path`) and the `TIER` configuration. The branch comes from `TIER` with non-alphanumerics removed and letters lowercased. The backend refuses to start if `TIER` or `MODEL_CONTENT` (`repo_url`, `content_path`) is missing. The same URL is used to load the data model manifest and model files, so the backend no longer uses the `MODEL_URL` override or a built-in default URL. Hidden models are excluded from `listSubmissions` filters and rejected by `createSubmission`. The manifest is cached for the `ttl_minutes` set in the `MODEL_CONTENT` configuration document (default 24 hours). The list of available data commons is derived from the keys of the model manifest (`content.json`) via `DataModelService.getDataModels()`. The legacy `DATA_COMMONS_LIST` configuration document is no longer read by the backend (the validator still reads it until its own ticket lands). The legacy `HIDDEN_MODELS` configuration document and environment variable are no longer read by the backend.

### Creating a .env File

1. Locate the [**env.template**](./env.template) file and create a copy
2. Rename the copy to **.env**
3. Replace the variable values in the ".env" file with the correct values for your target runtime environment
4. Save the .env file

## Running the CRDC DataHub Backend API

1. Verify that all the [prerequisites](#prerequisites) listed in this document are satisfied
2. Set up the required runtime environment variables
3. Install dependencies with npm using the following command: ```npm install```
4. Run the CRDC DataHub Backend API with the following command: ```npm start```

**Note**: Steps 1-3 are only required the first time that you are running this program. If there are no changes to the code, then this can be re-run using only step 4.

## List of API Endpoints

 - **/version** - Accepts ```GET``` requests and returns the values of the **VERSION** and **DATE** environment variables in JSON format
 - **/ping** - Accepts ```GET``` requests and returns the string "pong", used primarily to check if this API is running
 - **/api/graphql** - Accepts ```POST``` requests containing GraphQL queries and returns the query results

