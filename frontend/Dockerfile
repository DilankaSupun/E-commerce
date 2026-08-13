FROM node:20-alpine

WORKDIR /app

# Copy package.json and install dependencies
COPY package*.json ./
RUN npm install

# Copy all files
COPY . .

# Build the Vite React application
RUN npm run build

# Expose port 3000
EXPOSE 3000

# Start the Express server
CMD ["node", "server.js"]
