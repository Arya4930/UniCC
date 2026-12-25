"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.fetchClassStatistics = void 0;
exports.default = AddClassData;
const classData_1 = __importDefault(require("./models/classData"));
const mongodb_1 = require("./clients/mongodb");
function getStatistics(data) {
    const variance = data.count > 0 ? data.m2 / data.count : 0;
    return {
        mean: data.mean,
        variance,
        sd: Math.sqrt(variance),
        count: data.count,
    };
}
async function AddClassData(classID, userId, marks) {
    if (!classID.trim()) {
        throw new Error('classID is required.');
    }
    if (!userId.trim()) {
        throw new Error('userId is required.');
    }
    if (!Number.isFinite(marks)) {
        throw new Error('marks must be a finite number.');
    }
    try {
        await (0, mongodb_1.connectDB)();
        const pipeline = [
            {
                $set: {
                    _alreadyIncluded: {
                        $in: [
                            { $literal: userId },
                            { $ifNull: ['$includesUsers', []] }
                        ]
                    },
                    _oldCount: {
                        $cond: [
                            {
                                $and: [
                                    { $isNumber: '$count' },
                                    { $gte: ['$count', 0] }
                                ]
                            },
                            '$count',
                            { $size: { $ifNull: ['$includesUsers', []] } }
                        ]
                    },
                    _oldMean: {
                        $ifNull: ['$mean', 0]
                    },
                    _oldM2: {
                        $cond: [
                            {
                                $and: [
                                    { $isNumber: '$m2' },
                                    { $gte: ['$m2', 0] }
                                ]
                            },
                            '$m2',
                            {
                                $multiply: [
                                    {
                                        $pow: [
                                            { $ifNull: ['$sd', 0] },
                                            2
                                        ]
                                    },
                                    {
                                        $cond: [
                                            {
                                                $and: [
                                                    { $isNumber: '$count' },
                                                    { $gte: ['$count', 0] }
                                                ]
                                            },
                                            '$count',
                                            { $size: { $ifNull: ['$includesUsers', []] } }
                                        ]
                                    }
                                ]
                            }
                        ]
                    }
                }
            },
            {
                $set: {
                    includesUsers: {
                        $cond: [
                            '$_alreadyIncluded',
                            { $ifNull: ['$includesUsers', []] },
                            {
                                $concatArrays: [
                                    { $ifNull: ['$includesUsers', []] },
                                    [{ $literal: userId }]
                                ]
                            }
                        ]
                    },
                    count: {
                        $cond: [
                            '$_alreadyIncluded',
                            '$_oldCount',
                            { $add: ['$_oldCount', 1] }
                        ]
                    },
                    mean: {
                        $cond: [
                            '$_alreadyIncluded',
                            '$_oldMean',
                            {
                                $let: {
                                    vars: {
                                        delta: {
                                            $subtract: [
                                                { $literal: marks },
                                                '$_oldMean'
                                            ]
                                        },
                                        newCount: {
                                            $add: ['$_oldCount', 1]
                                        }
                                    },
                                    in: {
                                        $add: [
                                            '$_oldMean',
                                            { $divide: ['$$delta', '$$newCount'] }
                                        ]
                                    }
                                }
                            }
                        ]
                    },
                    m2: {
                        $cond: [
                            '$_alreadyIncluded',
                            '$_oldM2',
                            {
                                $let: {
                                    vars: {
                                        delta: {
                                            $subtract: [
                                                { $literal: marks },
                                                '$_oldMean'
                                            ]
                                        },
                                        newCount: {
                                            $add: ['$_oldCount', 1]
                                        }
                                    },
                                    in: {
                                        $let: {
                                            vars: {
                                                newMean: {
                                                    $add: [
                                                        '$_oldMean',
                                                        {
                                                            $divide: [
                                                                '$$delta',
                                                                '$$newCount'
                                                            ]
                                                        }
                                                    ]
                                                }
                                            },
                                            in: {
                                                $add: [
                                                    '$_oldM2',
                                                    {
                                                        $multiply: [
                                                            '$$delta',
                                                            {
                                                                $subtract: [
                                                                    { $literal: marks },
                                                                    '$$newMean'
                                                                ]
                                                            }
                                                        ]
                                                    }
                                                ]
                                            }
                                        }
                                    }
                                }
                            }
                        ]
                    }
                }
            },
            {
                $unset: [
                    '_alreadyIncluded',
                    '_oldCount',
                    '_oldMean',
                    '_oldM2'
                ]
            }
        ];
        const updatedClassData = (await classData_1.default.findOneAndUpdate({ classID }, pipeline, {
            upsert: true,
            returnDocument: 'after',
            updatePipeline: true,
        }).lean().exec());
        if (!updatedClassData) {
            throw new Error("Failed to update class statistics");
        }
        return getStatistics(updatedClassData);
    }
    catch (error) {
        throw new Error(`Failed to add class data for classID "${classID}": ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
}
const fetchClassStatistics = async (classID) => {
    if (!classID.trim()) {
        throw new Error('classID is required.');
    }
    try {
        await (0, mongodb_1.connectDB)();
        const classData = await classData_1.default.findOne({ classID });
        if (!classData) {
            throw new Error(`No data found for classID "${classID}".`);
        }
        return getStatistics(classData);
    }
    catch (error) {
        throw new Error(`Failed to fetch class statistics for classID "${classID}": ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
};
exports.fetchClassStatistics = fetchClassStatistics;
//# sourceMappingURL=addClassData.js.map