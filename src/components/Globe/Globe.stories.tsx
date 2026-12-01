import type { Meta, StoryObj } from "@storybook/react";
import { Globe } from "./Globe";

const meta: Meta<typeof Globe> = {
  title: "Components/Globe",
  component: Globe,
  tags: ["autodocs"],
  parameters: { layout: "fullscreen" },
  argTypes: {
    color: { control: "text" },
    count: { control: { type: "number", min: 600, max: 6000, step: 100 } },
    size: { control: { type: "range", min: 0.3, max: 1, step: 0.05 } },
    speed: { control: { type: "number", min: 0, max: 60 } },
    tilt: { control: { type: "number", min: 0, max: 90 } },
    stars: { control: "boolean" },
    opacity: { control: { type: "range", min: 0, max: 1, step: 0.05 } },
    blur: { control: { type: "number", min: 0, max: 40 } },
    sound: { control: "boolean" },
    volume: { control: { type: "range", min: 0, max: 1, step: 0.05 } },
  },
  args: {
    count: 2600,
    size: 0.7,
    speed: 8,
    tilt: 23.4,
    stars: true,
    opacity: 0.9,
    blur: 0,
    sound: false,
    volume: 0.5,
  },
};

export default meta;
type Story = StoryObj<typeof Globe>;

const Stage = ({ children }: { children: React.ReactNode }) => (
  <div className="relative h-80 overflow-hidden rounded-[var(--radius-large)] bg-[var(--color-bg-primary)]">
    {children}
    <div className="relative z-10 flex h-full items-end justify-center pb-4 text-[var(--color-text-primary)]">
      Earth
    </div>
  </div>
);

export const Default: Story = {
  render: (args) => (
    <Stage>
      <Globe {...args} />
    </Stage>
  ),
};

export const WithSound: Story = {
  args: { sound: true },
  render: (args) => (
    <Stage>
      <Globe {...args} />
    </Stage>
  ),
};

export const Dense: Story = {
  args: { count: 5000 },
  render: (args) => (
    <Stage>
      <Globe {...args} />
    </Stage>
  ),
};

export const Fast: Story = {
  args: { speed: 30 },
  render: (args) => (
    <Stage>
      <Globe {...args} />
    </Stage>
  ),
};

export const WithoutStars: Story = {
  args: { stars: false },
  render: (args) => (
    <Stage>
      <Globe {...args} />
    </Stage>
  ),
};

export const CustomColor: Story = {
  args: { color: "var(--color-secondary)" },
  render: (args) => (
    <Stage>
      <Globe {...args} />
    </Stage>
  ),
};
