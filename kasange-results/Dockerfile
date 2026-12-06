FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
ARG VITE_API_URL=http://localhost:8000
ARG VITE_MOCK=false
ARG VITE_SITE_URL=http://localhost:5173
ARG VITE_RESULTS_URL=http://localhost:5174/login
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_MOCK=$VITE_MOCK
ENV VITE_SITE_URL=$VITE_SITE_URL
ENV VITE_RESULTS_URL=$VITE_RESULTS_URL
RUN npm run build

FROM nginx:1.27-alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
