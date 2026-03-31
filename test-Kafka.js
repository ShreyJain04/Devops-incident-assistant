const { Kafka } = require('kafkajs');

const kafka = new Kafka({
  clientId: 'test-client',
  brokers: ['localhost:9092']
});

const producer = kafka.producer();
const consumer = kafka.consumer({ groupId: 'test-group' });

const run = async () => {
  await producer.connect();
  await consumer.connect();
  await consumer.subscribe({ topic: 'test-topic', fromBeginning: true });

  await producer.send({
    topic: 'test-topic',
    messages: [{ value: 'Hello from Kafka! Pipeline is working.' }]
  });
  console.log('Message produced successfully');

  await consumer.run({
    eachMessage: async ({ message }) => {
      console.log('Message consumed:', message.value.toString());
      process.exit(0);
    }
  });
};

run().catch(console.error);