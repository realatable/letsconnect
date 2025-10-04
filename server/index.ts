import express, { type Request, Response, NextFunction } from "express";
import compression from "compression";
import { registerRoutes } from "./routes";
import { setupVite, serveStatic, log } from "./vite";

const app = express();

// DEBUG: Add request logger to track all incoming requests
app.use((req, res, next) => {
  console.log(`🔍 SERVER REQUEST: ${req.method} ${req.path}`, {
    hasBody: !!req.body && Object.keys(req.body).length > 0,
    query: req.query,
    contentType: req.headers['content-type']
  });
  next();
});

// Enable compression for all responses
app.use(compression({
  level: 6, // Good balance between compression and speed
  threshold: 1024, // Only compress responses > 1KB
  filter: (req, res) => {
    // Don't compress responses if this request is from a client that doesn't support it
    if (req.headers['x-no-compression']) {
      return false;
    }
    // Use compression filter function
    return compression.filter(req, res);
  }
}));

// Deployment version tracking for cache debugging
const DEPLOYMENT_VERSION = process.env.DEPLOYMENT_VERSION || Date.now().toString();

// Add cache busting headers for JavaScript bundles to prevent blank page issues
app.use('/assets', (req, res, next) => {
  if (req.url.endsWith('.js') || req.url.endsWith('.css')) {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('X-Deployment-Version', DEPLOYMENT_VERSION);
  }
  next();
});

// Enhanced cache control for all static assets
app.use((req, res, next) => {
  if (req.url.includes('/dist/') || req.url.includes('public/')) {
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('X-Deployment-Version', DEPLOYMENT_VERSION);
  }
  next();
});

// Raw body middleware for Stripe webhook signature verification (production only)
// SECURITY: Move webhook outside /api routes to bypass user middleware that creates anonymous users
if (process.env.NODE_ENV !== 'development') {
  app.use('/stripe/webhook', express.raw({ type: 'application/json' }));
}

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: false, limit: '50mb' }));

// Disable etag to prevent caching issues in production
app.disable('etag');

// Add Cache-Control: no-store headers for all /api routes
app.use('/api', (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      if (logLine.length > 80) {
        logLine = logLine.slice(0, 79) + "…";
      }

      log(logLine);
    }
  });

  next();
});

(async () => {
  const server = await registerRoutes(app);

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    res.status(status).json({ message });
    throw err;
  });

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (app.get("env") === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  // ALWAYS serve the app on port 5000
  // this serves both the API and the client.
  // It is the only port that is not firewalled.
  const port = 5000;
  server.listen({
    port,
    host: "0.0.0.0",
    reusePort: true,
  }, () => {
    log(`serving on port ${port}`);
    
    // Log subscription enforcement status
    const enforceSubscription = process.env.ENFORCE_SUBSCRIPTION === 'true';
    console.log(`📋 SUBSCRIPTION ENFORCEMENT = ${enforceSubscription ? 'ENABLED' : 'DISABLED'} (ENFORCE_SUBSCRIPTION=${process.env.ENFORCE_SUBSCRIPTION || 'not set'})`);
  });
})();
