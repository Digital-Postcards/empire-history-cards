# Digital Humanities Production Deployment - GitHub Actions Self-Hosted Runner Setup (Ubuntu)

This repository contains a GitHub Actions workflow to automate the deployment of both frontend and backend applications using a self-hosted GitHub Actions runner on the Ubuntu server.

## Prerequisites

Before setting up the self-hosted runner, ensure you have:

- The Ubuntu server to host the runner
- A GitHub repository with workflow permissions enabled
- Node.js installed
- PM2 installed globally for process management (`npm install -g pm2`)
- SSH access to the deployment server

## Setting Up the Self-Hosted GitHub Actions Runner on Ubuntu

### 1. Navigate to Your GitHub Repository

- Go to `Settings > Actions > Runners`
- Click `New self-hosted runner`
- Select `Linux` and follow the displayed instructions

### 2. Download and Configure the Runner

```sh
mkdir actions-runner && cd actions-runner
curl -o actions-runner-linux.tar.gz -L https://github.com/actions/runner/releases/download/v2.308.0/actions-runner-linux-x64-2.308.0.tar.gz
tar xzf ./actions-runner-linux.tar.gz
```

### 3. Configure the Runner

```sh
./config.sh --url https://github.com/YOUR_GITHUB_USERNAME/YOUR_REPO --token YOUR_RUNNER_TOKEN --labels ubuntu
```

Replace `YOUR_GITHUB_USERNAME/YOUR_REPO` with your repository details. The `ubuntu` label is needed because `deploy.yml` runs on `[ubuntu]`.

### 4. Start the Runner

#### Note: Before you run the action runner, make sure you have already connected the local machine to VPN.

```sh
./run.sh
```

To keep the runner running in the background:

```sh
./svc.sh install
./svc.sh start
```

## Workflow Overview

The GitHub Actions workflow (`.github/workflows/deploy.yml`) automates the deployment of the frontend and backend applications. It only runs after the Jest tests (`jest_tests.yml`) and Playwright tests (`deploy_playwrightTests.yml`) pass.

CodeQL (`codeql.yml`) also scans the code on every push and pull request to `main`.

### Deployment Steps

#### **Frontend Deployment**

1. **Checkout Code**: Fetches the latest code.
2. **Setup Node.js**: Installs the required Node.js version.
3. **Build Frontend**: Pulls the latest code on the server and builds the frontend.
4. **Deploy**: Copies the build into `/var/www/digitalhum`.

#### **Backend Deployment**

1. **Checkout Code**: Fetches the latest code.
2. **Deploy Backend**:
   - Pulls the latest backend code.
   - Builds and restarts the backend using PM2.

## Running the Workflow

### 1. Push Changes to Main Branch

- A push to the `main` branch runs the Jest tests, then the Playwright tests, then the deployment if both pass.

### 2. Monitor Workflow Execution

- Navigate to `Actions` in the GitHub repository to monitor the deployment progress.

## Environment Variables and Secrets

Ensure the following GitHub secrets are set in your repository(on GitHub not locally):

- `REACT_APP_SERVER_URL`: Backend API URL for frontend configuration.
- `SERVER_SSH_PASSWORD`: Server password, used with sudo to copy the frontend build.
- `JWT_SECRET_KEY`: Secret key for the backend in production.
- `SECRET_KEY`: Secret key for the backend in the Playwright tests.
- `ADMIN_EMAIL`, `ADMIN_PASSWORD`: Admin login passed to the Playwright test seeding.

## Stopping the Runner

To stop the runner:

```sh
./svc.sh stop
```

To remove the runner:

```sh
./svc.sh uninstall
```

## Other

For more details, read about self-hosted action runner here - https://docs.github.com/en/actions/hosting-your-own-runners/managing-self-hosted-runners/about-self-hosted-runners
