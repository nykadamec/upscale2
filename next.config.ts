// next.config.js
/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    allowedDevOrigins: ['*'], // povolí všechny originy v dev režimu
  },

};

module.exports = nextConfig;