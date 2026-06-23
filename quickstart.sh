#!/bin/bash
# Quick Start Script for Playwright Framework

echo "======================================================================="
echo "  Playwright Automation Framework - Quick Start"
echo "======================================================================="
echo ""

# Check if node_modules exists
if [ ! -d "node_modules" ]; then
    echo "📦 Installing dependencies..."
    npm install
    echo "✅ Dependencies installed"
else
    echo "✅ Dependencies already installed"
fi

# Check if browsers are installed
echo ""
echo "🌐 Installing browsers..."
npx playwright install --with-deps

# Show available tests
echo ""
echo "📋 Available Tests:"
npm test -- --list

echo ""
echo "======================================================================="
echo "  Ready to run tests!"
echo "======================================================================="
echo ""
echo "Quick Commands:"
echo "  npm test              - Run all tests"
echo "  npm run smoke         - Run smoke tests"
echo "  npm run test:headed   - Run with visible browser"
echo "  npm run report        - Generate Allure report"
echo ""
