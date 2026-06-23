pipeline {

    agent any

    environment {
        BASE_URL = 'https://76vwx787-3001.inc1.devtunnels.ms/login'
        HEADLESS = 'true'
        BROWSERS = 'chromium,firefox,webkit'
        WORKERS = '4'
        FULLY_PARALLEL = 'true'
        RETRIES = '1'
        TIMEOUT = '60000'
        CI = 'true'
    }

    options {
        timeout(time: 2, unit: 'HOURS')
        timestamps()
        buildDiscarder(logRotator(numToKeepStr: '15'))
        disableConcurrentBuilds()
    }

    tools {
        nodejs 'NodeJS'
    }

    stages {

        stage('Checkout') {
            steps {
                echo '====== Checking out source code ======'
                checkout scm
            }
        }

        stage('Install Dependencies') {
            steps {
                echo '====== Installing npm packages ======'
                sh 'npm ci || npm install'
            }
        }

        stage('Install Playwright Browsers') {
            steps {
                echo '====== Installing Playwright browsers ======'
                sh 'npx playwright install --with-deps chromium firefox webkit'
            }
        }

        stage('Smoke Tests') {
            steps {
                echo '====== Running @smoke tests ======'
                withCredentials([
                    usernamePassword(
                        credentialsId: 'playwright-login-credentials',
                        usernameVariable: 'USERNAME',
                        passwordVariable: 'PASSWORD'
                    )
                ]) {
                    sh 'npm run smoke:parallel:cross-browser || true'
                }
            }
        }

        stage('Regression Tests') {
            when {
                anyOf {
                    branch 'main'
                    branch 'master'
                    branch 'develop'
                }
            }
            steps {
                echo '====== Running @regression tests ======'
                withCredentials([
                    usernamePassword(
                        credentialsId: 'playwright-login-credentials',
                        usernameVariable: 'USERNAME',
                        passwordVariable: 'PASSWORD'
                    )
                ]) {
                    sh 'npm run regression:parallel:cross-browser || true'
                }
            }
        }

        stage('Generate Allure Report') {
            steps {
                echo '====== Generating Allure HTML report ======'
                sh 'npm run allure:generate || true'
            }
        }

        stage('Post Execution') {
            steps {
                echo '====== Post-execution: zip report & email ======'
                sh 'npm run post:execution || true'
            }
        }
    }

    post {
        always {
            echo '====== Post-build actions ======'

            archiveArtifacts(
                artifacts: 'reports/**,logs/**,test-results/**',
                allowEmptyArchive: true,
                fingerprint: true
            )

            script {
                if (fileExists('reports/allure-results')) {
                    allure([
                        includeProperties: false,
                        jdk: '',
                        results: [[path: 'reports/allure-results']]
                    ])
                }
            }

            publishHTML(target: [
                allowMissing: true,
                alwaysLinkToLastBuild: true,
                keepAll: true,
                reportDir: 'reports/playwright-html',
                reportFiles: 'index.html',
                reportName: 'Playwright HTML Report',
                reportTitles: 'Playwright Execution Report'
            ])

            junit(
                testResults: 'test-results/**/*.xml',
                allowEmptyResults: true
            )
        }

        success {
            emailext(
                subject: "SUCCESS: ${env.JOB_NAME} #${env.BUILD_NUMBER}",
                body: """\
                    Playwright automation completed successfully.

                    Job: ${env.JOB_NAME}
                    Build: ${env.BUILD_NUMBER}
                    Branch: ${env.BRANCH_NAME}
                    Allure Report: ${env.BUILD_URL}allure/
                    Playwright HTML: ${env.BUILD_URL}Playwright_HTML_Report/
                """,
                to: '${DEFAULT_RECIPIENTS}',
                mimeType: 'text/plain'
            )
        }

        failure {
            emailext(
                subject: "FAILED: ${env.JOB_NAME} #${env.BUILD_NUMBER}",
                body: """\
                    Playwright automation build failed.

                    Job: ${env.JOB_NAME}
                    Build: ${env.BUILD_NUMBER}
                    Check console log and Allure report for failure details.
                """,
                to: '${DEFAULT_RECIPIENTS}',
                mimeType: 'text/plain',
                attachLog: true
            )
        }

        unstable {
            echo '====== Build marked UNSTABLE ======'
        }
    }
}
