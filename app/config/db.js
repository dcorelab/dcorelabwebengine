<<<<<<< HEAD
const mongoose = require('mongoose');

const SERVER_SELECTION_TIMEOUT_MS = 8000;

// Cached per function instance so warm invocations reuse the open connection.
let connectionPromise = null;

const connectDB = () => {
  if (!process.env.MONGO_URI) {
    return Promise.reject(new Error('MONGO_URI must be configured'));
  }

  if (mongoose.connection.readyState === 1) {
    return Promise.resolve(mongoose.connection);
  }

  if (!connectionPromise) {
    connectionPromise = mongoose
      .connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS })
      .then((instance) => {
        console.log('MongoDB connected');
        return instance.connection;
      })
      .catch((error) => {
        connectionPromise = null;
        throw error;
      });
  }

  return connectionPromise;
};

module.exports = connectDB;
=======
const mongoose=require('mongoose');let connecting;module.exports=async function connectDB(){if(mongoose.connection.readyState===1)return mongoose.connection;if(!process.env.MONGO_URI)throw new Error('MONGO_URI is required');if(!connecting)connecting=mongoose.connect(process.env.MONGO_URI).catch(err=>{connecting=null;throw err;});return connecting;};
>>>>>>> origin/main
