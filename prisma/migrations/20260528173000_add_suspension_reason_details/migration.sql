-- Add optional details text for custom suspension reasons (e.g. "Outro")
ALTER TABLE "suspensions"
ADD COLUMN "reason_details" TEXT;
