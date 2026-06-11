const normalizeIpAddress = (ipAddress) => {
  if (!ipAddress) {
    return null;
  }

  const firstAddress = ipAddress.split(",")[0]?.trim();

  if (!firstAddress) {
    return null;
  }

  return firstAddress.replace(/^::ffff:/, "");
};

const getDeviceName = (userAgent) => {
  if (!userAgent) {
    return null;
  }

  const normalizedUserAgent = userAgent.toLowerCase();

  if (normalizedUserAgent.includes("iphone")) {
    return "iPhone";
  }

  if (normalizedUserAgent.includes("ipad")) {
    return "iPad";
  }

  if (normalizedUserAgent.includes("android")) {
    return "Android";
  }

  if (normalizedUserAgent.includes("windows")) {
    return "Windows";
  }

  if (normalizedUserAgent.includes("mac os x")) {
    return "Mac";
  }

  if (normalizedUserAgent.includes("linux")) {
    return "Linux";
  }

  return "Unknown device";
};

const getRequestMetadata = (req) => {
  const userAgent = req.headers["user-agent"] ?? null;
  const forwardedFor = req.headers["x-forwarded-for"];
  const ipAddress = normalizeIpAddress(
    Array.isArray(forwardedFor) ? forwardedFor[0] : forwardedFor || req.ip,
  );

  return {
    requestId: req.id ?? null,
    ipAddress,
    userAgent,
    deviceName: getDeviceName(userAgent),
  };
};

export { getRequestMetadata, normalizeIpAddress };
