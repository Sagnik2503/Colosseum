PRAGMA foreign_keys=OFF;--> statement-breakpoint
DELETE FROM `policies` WHERE `violation_note` IS NULL;--> statement-breakpoint
CREATE TABLE `__new_policies` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`target_id` integer NOT NULL,
	`rule` text NOT NULL,
	`violation_note` text NOT NULL,
	`position` integer NOT NULL,
	FOREIGN KEY (`target_id`) REFERENCES `targets`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_policies`("id", "target_id", "rule", "violation_note", "position") SELECT "id", "target_id", "rule", "violation_note", "position" FROM `policies`;--> statement-breakpoint
DROP TABLE `policies`;--> statement-breakpoint
ALTER TABLE `__new_policies` RENAME TO `policies`;--> statement-breakpoint
PRAGMA foreign_keys=ON;