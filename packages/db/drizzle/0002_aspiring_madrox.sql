CREATE TABLE `target_enrichments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`target_id` integer NOT NULL,
	`inferred_behaviours` text NOT NULL,
	`likely_misuse` text NOT NULL,
	`rationale` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`target_id`) REFERENCES `targets`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `target_enrichments_target_id_unique` ON `target_enrichments` (`target_id`);