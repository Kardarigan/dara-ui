import type { Meta, StoryObj } from "@storybook/react";
import { Tetris } from "./Tetris";

const meta: Meta<typeof Tetris> = {
  title: "Components/Tetris",
  component: Tetris,
  tags: ["autodocs"],
  parameters: { layout: "fullscreen" },
  argTypes: {
    count: { control: { type: "number", min: 0, max: 80 } },
    size: { control: { type: "number", min: 12, max: 64 } },
    opacity: { control: { type: "range", min: 0, max: 1, step: 0.05 } },
    colors: { control: "object" },
    rotate: { control: "boolean" },
    interactive: { control: "boolean" },
    sound: { control: "boolean" },
    volume: { control: { type: "range", min: 0, max: 1, step: 0.05 } },
  },
  args: {
    count: 18,
    size: 28,
    opacity: 0.5,
    rotate: true,
    interactive: true,
    sound: false,
    volume: 0.5,
  },
};

export default meta;
type Story = StoryObj<typeof Tetris>;

const Stage = ({ children }: { children: React.ReactNode }) => (
  <div className="relative h-64 overflow-hidden rounded-[var(--radius-large)] bg-[var(--color-bg-primary)]">
    {children}
    <div className="relative z-10 flex h-full items-center justify-center text-[var(--color-text-primary)]">
      Falling blocks
    </div>
  </div>
);

export const Default: Story = {
  render: (args) => (
    <Stage>
      <Tetris {...args} />
    </Stage>
  ),
};

export const WithSound: Story = {
  args: { sound: true },
  render: (args) => (
    <Stage>
      <Tetris {...args} />
    </Stage>
  ),
};

export const SingleColor: Story = {
  args: { colors: "#22d3ee" },
  render: (args) => (
    <Stage>
      <Tetris {...args} />
    </Stage>
  ),
};

export const MultipleColors: Story = {
  args: { colors: ["#f472b6", "#fbbf24", "var(--color-success)"], count: 30 },
  render: (args) => (
    <Stage>
      <Tetris {...args} />
    </Stage>
  ),
};

export const Straight: Story = {
  args: { rotate: false },
  render: (args) => (
    <Stage>
      <Tetris {...args} />
    </Stage>
  ),
};

export const SmallBlocks: Story = {
  args: { size: 16, count: 40 },
  render: (args) => (
    <Stage>
      <Tetris {...args} />
    </Stage>
  ),
};
