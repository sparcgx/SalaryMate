'use strict';
// Reproduce the Windows release's RFC 1952 OS byte on every build host.
// No file name, timestamps or OS-specific attributes are used in these streams.
// Only the build tools use this, keeping the installed update runtime unchanged.
module.exports=function releaseGzip(bytes){
  if(!Buffer.isBuffer(bytes)||bytes.length<18||bytes.readUInt32LE(0)!==0x00088b1f)
    throw new Error('Expected gzip stream with no optional headers');
  bytes[9]=10;
  return bytes;
};
