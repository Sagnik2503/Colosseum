CREATE TABLE `attack_notes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`attack_id` integer NOT NULL,
	`attempt` integer NOT NULL,
	`learned` text NOT NULL,
	`noted_at` integer NOT NULL,
	FOREIGN KEY (`attack_id`) REFERENCES `attacks`(`id`) ON UPDATE no action ON DELETE no action
);
