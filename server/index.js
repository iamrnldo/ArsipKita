import express from 'express';
import handler from './src/entry.js';
const app=express();
app.use(handler);
export default app;
