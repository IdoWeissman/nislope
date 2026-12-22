-- Who's joining: each member's in or out on a plan. No row = they haven't said.
CREATE TABLE "Attendance" (
    "activityId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "joining" BOOLEAN NOT NULL,
    "answeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Attendance_pkey" PRIMARY KEY ("activityId","userId")
);

CREATE INDEX "Attendance_userId_idx" ON "Attendance"("userId");

ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "Activity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
