FROM node:18-alpine
WORKDIR /usr/src/app
COPY package*.json ./
RUN npm install
COPY . .
EXPOSE 3000
CMD ["npm", "run", "dev"] 
# تأكد أن لديك سكريبت "dev" في package.json يشغل nodemon