import dotenv from 'dotenv';import {dirname,resolve} from 'node:path';import {fileURLToPath} from 'node:url';
dotenv.config({path:resolve(dirname(fileURLToPath(import.meta.url)),'../../.env')});
import mongoose from 'mongoose';import bcrypt from 'bcryptjs';import {User} from './models.js';
const uri=process.env.MONGODB_URI,email=process.env.ADMIN_EMAIL,password=process.env.ADMIN_PASSWORD;
if(!uri||!email||!password)throw new Error('MONGODB_URI, ADMIN_EMAIL and ADMIN_PASSWORD are required');
await mongoose.connect(uri);await User.updateOne({email:email.toLowerCase()},{$set:{name:'Admin',email:email.toLowerCase(),passwordHash:await bcrypt.hash(password,12),role:'admin'}},{upsert:true});await mongoose.disconnect();console.log('Admin account seeded');
