import { generateInterviewReport } from "../services/ai.service";
import { interviewReportModel } from "../models/interviewReport.model";
import type { Request, Response } from "express";
import { isObjectIdOrHexString } from "mongoose";
import { PDFParse } from "pdf-parse";
import z from "zod";

const prepTaskUpdateSchema = z.object({
  dayIndex: z.int().nonnegative(),
  taskIndex: z.int().nonnegative(),
  completed: z.boolean(),
});

const generateInterviewReportController = async (
  req: Request,
  res: Response,
): Promise<any> => {
  try {
    if (!req.file) {
      return res
        .status(400)
        .json({ success: false, message: "Resume file is required" });
    }

    const resumeContent = await new PDFParse(
      Uint8Array.from(req.file.buffer),
    ).getText();
    const { selfDescription, jobDescription } = req.body;

    const interviewReportByAi = await generateInterviewReport({
      resume: resumeContent.text,
      selfDescription,
      jobDescription,
    });

    const interviewReport = await interviewReportModel.create({
      userId: req.user.id,
      resume: resumeContent.text,
      selfDescription,
      jobDescription,
      matchScore: interviewReportByAi.matchScore,
      technicalQuestions: interviewReportByAi.technicalQuestions,
      behavioralQuestions: interviewReportByAi.behavioralQuestions,
      skillGaps: interviewReportByAi.skillGaps,
      preparationPlan: interviewReportByAi.preparationPlan,
      title: interviewReportByAi.title,
    });

    return res.status(201).json({
      success: true,
      message: "Interview report generated successfully",
      data: interviewReport,
    });
  } catch (error) {
    console.error("Error generating interview report:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
};

const getInterviewReportByIdController = async (
  req: Request,
  res: Response,
): Promise<any> => {
  try {
    const { id } = req.params;
    const report = await interviewReportModel.findById(id);
    if (!report) {
      return res
        .status(404)
        .json({ success: false, message: "Interview report not found" });
    }

    if (report.userId?.toString() !== req.user.id) {
      return res
        .status(403)
        .json({ success: false, message: "Unauthorized access to report" });
    }

    return res.status(200).json({
      success: true,
      data: report,
    });
  } catch (error) {
    console.error("Error fetching interview report:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
};

const getAllInterviewReportsController = async (
  req: Request,
  res: Response,
): Promise<any> => {
  try {
    const reports = await interviewReportModel
      .find({ userId: req.user.id })
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      data: reports,
    });
  } catch (error) {
    console.error("Error fetching all interview reports:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
};

const updatePrepTaskController = async (req: Request, res: Response) => {
  const { id } = req.params;
  const update = prepTaskUpdateSchema.safeParse(req.body);

  if (!isObjectIdOrHexString(id) || !update.success) {
    return res
      .status(400)
      .json({ success: false, message: "Invalid prep task update" });
  }

  const { dayIndex, taskIndex, completed } = update.data;
  const taskKey = `${dayIndex}-${taskIndex}`;

  try {
    const result = await interviewReportModel.updateOne(
      {
        _id: id,
        userId: req.user.id,
        [`preparationPlan.${dayIndex}.tasks.${taskIndex}`]: { $exists: true },
      },
      completed
        ? { $addToSet: { completedTasks: taskKey } }
        : { $pull: { completedTasks: taskKey } },
    );

    if (result.matchedCount === 0) {
      return res
        .status(404)
        .json({ success: false, message: "Interview report or prep task not found" });
    }

    return res.status(204).end();
  } catch (error) {
    console.error("Error saving prep task progress:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
};

const deleteInterviewReportController = async (
  req: Request,
  res: Response,
): Promise<any> => {
  try {
    const { id } = req.params;
    const report = await interviewReportModel.findById(id);
    if (!report) {
      return res
        .status(404)
        .json({ success: false, message: "Interview report not found" });
    }

    if (report.userId?.toString() !== req.user.id) {
      return res
        .status(403)
        .json({ success: false, message: "Unauthorized access to report" });
    }

    await interviewReportModel.findByIdAndDelete(id);

    return res.status(200).json({
      success: true,
      message: "Interview report deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting interview report:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
};

export {
  generateInterviewReportController,
  getInterviewReportByIdController,
  getAllInterviewReportsController,
  updatePrepTaskController,
  deleteInterviewReportController,
};
