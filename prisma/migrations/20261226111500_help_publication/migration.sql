-- No existing draft or approval becomes public. Revision history remains immutable.
CREATE TABLE "HelpRelease" (
 "guide" TEXT PRIMARY KEY,
 "version" INTEGER NOT NULL,
 "releasedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE ("guide","version"),
 FOREIGN KEY ("guide","version") REFERENCES "HelpRevision" ("guide","version") ON DELETE RESTRICT
);
ALTER TABLE "HelpRelease" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "HelpMetric" (
 "guide" TEXT NOT NULL,
 "version" INTEGER NOT NULL,
 "event" TEXT NOT NULL,
 "day" DATE NOT NULL DEFAULT CURRENT_DATE,
 "total" INTEGER NOT NULL DEFAULT 1,
 PRIMARY KEY ("guide","version","event","day")
);
ALTER TABLE "HelpMetric" ENABLE ROW LEVEL SECURITY;
