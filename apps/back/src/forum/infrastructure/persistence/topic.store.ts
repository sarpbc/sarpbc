import type { EntityManager } from "@mikro-orm/postgresql";
import { Topic } from "./topic.entity";
import { topicSnapshot } from "./forum.mapper";
import type { TopicRecord } from "../../application/models";
import type { TopicStore } from "../../application/ports";

const populate = ["posts", "posts.author"] as const;

export class MikroTopicStore implements TopicStore {
  constructor(private readonly em: EntityManager) {}

  async findAllTopics() {
    const rows = await this.em.findAll(Topic, { populate });

    return rows.map(topicSnapshot);
  }

  async findById(id: string) {
    const row = await this.em.findOne(Topic, { id }, { populate });

    return row && topicSnapshot(row);
  }

  async findByTitle(title: string) {
    const row = await this.em.findOne(Topic, { title });

    return row && topicSnapshot(row);
  }

  async save(model: TopicRecord) {
    const row = new Topic();
    row.id = model.id;
    row.title = model.title;
    row.description = model.description;
    row.createdAt = model.createdAt;
    row.updatedAt = model.updatedAt;
    this.em.persist(row);
  }
}
